import { savePhoneFromImportedMessages } from '../common/customer-phone-store';
import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Injectable, Logger, Post } from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';
import { Roles } from '../auth/auth.decorators';
import { dongKhachFb, khoangNgayVN, nhipTheoMucDung, themNhatKy, type CuocTroChuyenFb, type DongNhatKyFb, type TinFbCu } from '../common/facebook';
import { tomTat } from '../common/text';
import { Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import type { TepDaLuu } from '../storage/attachments.service';
import { TourInterestService } from '../tour-interest/tour-interest.service';
import { FacebookService, GioiHanFbError } from './facebook.service';

export type TienDoNhapFb = {
  dang: boolean; tong: number; xong: number; khachMoi: number; tinThem: number; tinFacebook: number; loi: number; lyDo: string | null; loiDau: string | null; batDau: string | null; ketThuc: string | null;
  /** Khoảng ngày (YYYY-MM-DD, giờ VN) của đợt đang/vừa chạy; null là không giới hạn đầu đó. */
  tuNgay: string | null; denNgay: string | null; daDung: boolean; toiDa: number;
  /** Khách đã có từ lần lấy trước, và số khách được bù ảnh đại diện lần này. */
  khachDaCo: number; anhBu: number;
  /** Nhật ký từng bước, hiện như cửa sổ lệnh (tối đa `SO_DONG_NHAT_KY` dòng mới nhất). */
  nhatKy: DongNhatKyFb[];
};
const TIEN_DO_RONG: TienDoNhapFb = { dang: false, tong: 0, xong: 0, khachMoi: 0, tinThem: 0, tinFacebook: 0, loi: 0, lyDo: null, loiDau: null, batDau: null, ketThuc: null, tuNgay: null, denNgay: null, daDung: false, toiDa: 0, khachDaCo: 0, anhBu: 0, nhatKy: [] };
export const SO_KHACH_MOI_DOT = 3000;

export class NhapFbDto {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Từ ngày phải có dạng YYYY-MM-DD' }) tuNgay?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Đến ngày phải có dạng YYYY-MM-DD' }) denNgay?: string;
}
const TEN_DINH_KEM: Record<string, string> = { image: 'ảnh', sticker: 'sticker', file: 'tệp', video: 'video' };
const TEN_CHUA_RO = 'Khách chưa rõ tên';
const nghi = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Lấy hội thoại Messenger có từ trước (webhook chỉ báo tin mới, chủ dự án yêu cầu 2026-12-09). Chỉ GHI LẠI lịch sử:
 * không trả lời tự động, không đổi trạng thái hội thoại đã có, không báo nhân viên. Meta chỉ cho đọc 20 tin gần nhất mỗi khách.
 * Tin đã có thì bỏ qua (theo mã tin `fb:<mid>`, hoặc cùng chiều, cùng nội dung, lệch dưới 3 phút với tin hệ thống đã gửi).
 */
@Injectable()
export class FacebookSyncService {
  private log = new Logger('FacebookSync');
  private tienDo: TienDoNhapFb = { ...TIEN_DO_RONG };
  constructor(private prisma: PrismaService, private fb: FacebookService, private realtime: RealtimeGateway, private nhuCau: TourInterestService) {}

  layTienDo(): TienDoNhapFb {
    return this.tienDo;
  }

  /**
   * Admin bấm "Lấy hội thoại cũ từ Facebook": chạy nền, trả về ngay. Không chạy hai lần cùng lúc.
   * Chia đợt theo khoảng ngày khách nhắn gần nhất (giờ VN), mỗi đợt tối đa `SO_KHACH_MOI_DOT` khách mới nhất trong khoảng.
   */
  batDau(dto: NhapFbDto = {}, toiDaKhach = SO_KHACH_MOI_DOT, nghiMs = 300): TienDoNhapFb {
    if (this.tienDo.dang) throw new ConflictException('Đang lấy hội thoại cũ, đợi chạy xong hoặc bấm Dừng');
    const khoang = khoangNgayVN(dto.tuNgay, dto.denNgay);
    if (typeof khoang === 'string') throw new BadRequestException(khoang);
    this.dungLai = false;
    this.tienDo = { ...TIEN_DO_RONG, dang: true, batDau: new Date().toISOString(), tuNgay: dto.tuNgay ?? null, denNgay: dto.denNgay ?? null, toiDa: toiDaKhach };
    const chuKhoang = dto.tuNgay || dto.denNgay ? `khách nhắn từ ${dto.tuNgay ?? 'đầu'} đến ${dto.denNgay ?? 'nay'}` : 'mọi khách';
    this.ghiNhatKy('tt', `Bắt đầu: ${chuKhoang}, tối đa ${toiDaKhach} khách. Đang lấy danh sách khách từ Facebook...`);
    void this.chay(khoang, toiDaKhach, nghiMs).catch((e: Error) => {
      this.log.error(`Lấy hội thoại Facebook cũ lỗi: ${e.message}`);
      this.ghiNhatKy('loi', `Dừng vì lỗi: ${e.message}`);
      this.tienDo = { ...this.tienDo, dang: false, lyDo: e.message, ketThuc: new Date().toISOString() };
    });
    return this.tienDo;
  }

  /** Dừng đợt đang chạy sau khách hiện tại. Tin đã lấy được giữ nguyên. */
  dung(): TienDoNhapFb {
    if (this.tienDo.dang && !this.dungLai) {
      this.dungLai = true;
      this.ghiNhatKy('canh', 'Đã bấm Dừng, xử lý xong khách hiện tại thì dừng');
    }
    return this.tienDo;
  }

  private dungLai = false;

  /** Mức đã dùng hạn mức API (0–100) theo phản hồi Facebook trong 1 giờ gần nhất; cũ hơn thì không tính (Meta tính hạn mức theo giờ). */
  private mucDungMoi(): number | null {
    const m = this.fb.mucDung;
    return m && Date.now() - new Date(m.luc).getTime() < 3600_000 ? m.phanTram : null;
  }

  private ghiNhatKy(muc: DongNhatKyFb['muc'], chu: string) {
    this.tienDo = { ...this.tienDo, nhatKy: themNhatKy(this.tienDo.nhatKy, { muc, chu }) };
  }

  private async chay(khoang: { tu: Date | null; den: Date | null }, toiDaKhach: number, nghiMs: number) {
    const ds = await this.fb.cuocTroChuyen(toiDaKhach, khoang, () => this.dungLai, (soTrang, soKhach) => {
      if (soTrang % 5 === 1) this.ghiNhatKy('tt', `Đã đọc ${soTrang} trang danh sách, có ${soKhach} khách trong khoảng ngày`);
    });
    this.tienDo = { ...this.tienDo, tong: ds.length };
    this.ghiNhatKy('tt', `Danh sách xong: ${ds.length} khách${ds.length >= toiDaKhach ? ` (chạm trần ${toiDaKhach}, đợt sau chọn khoảng ngày cũ hơn)` : ''}. Bắt đầu lấy tin từng khách.`);
    let nhip = nghiMs;
    for (const [i, k] of ds.entries()) {
      if (this.dungLai) break;
      const muc = this.mucDungMoi();
      const n = nhipTheoMucDung(muc, nghiMs);
      if (n === 'dung') {
        this.ghiNhatKy('canh', `Facebook báo ứng dụng đã dùng ${muc}% hạn mức gọi API. Dừng tại đây để chừa phần cho nhân viên nhắn khách. Chạy lại sau khoảng 1 giờ, khách đã lấy sẽ được bỏ qua.`);
        this.tienDo = { ...this.tienDo, lyDo: `Đã dùng ${muc}% hạn mức gọi API của Facebook nên tự dừng để nhân viên vẫn nhắn được khách. Chạy lại sau khoảng 1 giờ.` };
        break;
      }
      if (n !== nhip) {
        this.ghiNhatKy('canh', `Đã dùng ${muc ?? 0}% hạn mức gọi API: nghỉ ${(n / 1000).toLocaleString('vi-VN')} giây giữa 2 khách`);
        nhip = n;
      }
      try {
        const tin = await this.fb.tinCu(k.id);
        const { conversationId, moi, ten, anh } = await this.taoNeuChua(k, tin);
        const them = await this.ghiTin(conversationId, tin);
        await this.capNhatTomTat(conversationId);
        if (them) {
          try {
            await this.nhuCau.quetHoiThoai(conversationId);
          } catch (e) {
            this.log.warn(`Không quét được địa điểm cho tin Facebook cũ: ${(e as Error).message}`);
          }
        }
        const t = this.tienDo;
        this.tienDo = {
          ...t, xong: t.xong + 1, khachMoi: t.khachMoi + (moi ? 1 : 0), khachDaCo: t.khachDaCo + (moi ? 0 : 1), tinThem: t.tinThem + them, tinFacebook: t.tinFacebook + tin.length,
          anhBu: t.anhBu + (!moi && anh === 'co' ? 1 : 0),
        };
        const d = dongKhachFb({ thuTu: i + 1, tong: ds.length, ten, moi, tinFacebook: tin.length, tinThem: them, anh });
        this.ghiNhatKy(d.muc, d.chu);
      } catch (e) {
        if (e instanceof GioiHanFbError) {
          const sau = e.choPhut ? `khoảng ${e.choPhut} phút` : 'tối đa khoảng 1 giờ';
          this.ghiNhatKy('loi', `[${i + 1}/${ds.length}] Facebook đã khoá tạm vì hết hạn mức gọi API. Dừng cả đợt, ${sau} nữa mới chạy lại được. Tin khách vẫn về bình thường.`);
          this.tienDo = { ...this.tienDo, lyDo: `Facebook khoá tạm vì hết hạn mức gọi API (${sau}). Tin khách vẫn về; trả lời gấp thì dùng Meta Business Suite.` };
          break;
        }
        this.log.warn(`Lấy hội thoại Facebook ${k.id} lỗi: ${(e as Error).message}`);
        this.tienDo = { ...this.tienDo, xong: this.tienDo.xong + 1, loi: this.tienDo.loi + 1, loiDau: this.tienDo.loiDau ?? (e as Error).message };
        this.ghiNhatKy('loi', `[${i + 1}/${ds.length}] ${k.ten ?? TEN_CHUA_RO} · lỗi: ${(e as Error).message}`);
      }
      await nghi(nhip);
    }
    const t = this.tienDo;
    const dungSom = this.dungLai || !!t.lyDo;
    this.tienDo = { ...t, dang: false, daDung: dungSom, ketThuc: new Date().toISOString() };
    this.ghiNhatKy(dungSom ? 'canh' : 'ok', `${dungSom ? 'Đã dừng' : 'Xong'}: ${t.xong}/${t.tong} khách (${t.khachMoi} khách mới, ${t.khachDaCo} khách đã có), thêm ${t.tinThem}/${t.tinFacebook} tin, bù ảnh ${t.anhBu} khách, ${t.loi} lỗi`);
    this.dungLai = false;
    this.realtime.emit('conversation:update', {});
    this.log.log(`Lấy hội thoại Facebook cũ xong: ${t.xong}/${t.tong} khách, ${t.khachMoi} khách mới, thêm ${t.tinThem}/${t.tinFacebook} tin, ${t.loi} lỗi`);
  }

  /**
   * Khách chưa có thì tạo khách và hội thoại Facebook (Đã xem, chưa ai phụ trách, chế độ bot).
   * `anh`: 'co' vừa lấy được ảnh, 'daCo' khách đã có ảnh từ trước, chuỗi khác là lý do Facebook không trả ảnh.
   */
  private async taoNeuChua(k: CuocTroChuyenFb, tin: TinFbCu[]): Promise<{ conversationId: string; moi: boolean; ten: string; anh: string }> {
    const cu = await this.prisma.customerIdentity.findUnique({ where: { channel_externalId: { channel: 'FACEBOOK', externalId: k.psid } }, select: { customerId: true, customer: { select: { avatarUrl: true, name: true } } } });
    if (cu) {
      const c = await this.prisma.conversation.findUnique({ where: { customerId_channel: { customerId: cu.customerId, channel: 'FACEBOOK' } }, select: { id: true } });
      if (c) {
        if (cu.customer.avatarUrl) return { conversationId: c.id, moi: false, ten: cu.customer.name, anh: 'daCo' };
        // Khách đã có mà chưa có ảnh (lần nhập trước Facebook không trả ảnh): thử lại một lần mỗi lần máy chủ chạy, đã thử thì bỏ (tốn lượt gọi API).
        if (this.fb.daThuAnhChua(k.psid)) return { conversationId: c.id, moi: false, ten: cu.customer.name, anh: 'đã thử trước đó, Facebook không trả' };
        const { anh, lyDoAnh } = await this.fb.hoSoKhach(k.psid, true);
        if (anh) await this.prisma.customer.update({ where: { id: cu.customerId }, data: { avatarUrl: anh } });
        return { conversationId: c.id, moi: false, ten: cu.customer.name, anh: anh ? 'co' : lyDoAnh ?? 'không rõ' };
      }
    }
    const hoSo = !cu ? await this.fb.hoSoKhach(k.psid, true, !k.ten) : { ten: null, anh: null, lyDoAnh: null };
    const anhKq = cu ? (cu.customer.avatarUrl ? 'daCo' : 'không thử lại (khách có từ kênh khác)') : hoSo.anh ? 'co' : hoSo.lyDoAnh ?? 'không rõ';
    const ten = k.ten ?? hoSo.ten ?? cu?.customer.name ?? TEN_CHUA_RO;
    const cuoi = tin.at(-1);
    const conversationId = await this.prisma.$transaction(async (tx) => {
      const customerId = cu?.customerId ?? (await tx.customer.create({ data: { name: ten, avatarUrl: hoSo.anh } })).id;
      if (!cu) await tx.customerIdentity.create({ data: { channel: 'FACEBOOK', externalId: k.psid, customerId } });
      const c = await tx.conversation.create({
        data: { customerId, channel: 'FACEBOOK', status: 'READ', mode: 'BOT', lastMessageAt: cuoi?.thoiGian ?? k.gio, lastMessagePreview: tomTat(cuoi?.text || '[Tin nhắn Facebook]') },
        select: { id: true },
      });
      return c.id;
    });
    return { conversationId, moi: !cu, ten: cu?.customer.name ?? ten, anh: anhKq };
  }

  /** Ảnh, sticker, PDF tải về lưu trong hệ thống; loại khác (hoặc tải lỗi) ghi dòng chữ kèm link gốc. Chữ đi với tệp đầu tiên. */
  private async thanhTin(t: TinFbCu): Promise<{ text: string; file?: TepDaLuu }[]> {
    if (!t.tep.length) return [{ text: t.text }];
    const ai = t.tuKhach ? 'Khách' : 'Trang';
    const ra: { text: string; file?: TepDaLuu }[] = [];
    for (const [i, d] of t.tep.entries()) {
      const kem = i === 0 ? t.text : '';
      const luu = /^(image|sticker|file)$/.test(d.loai) ? await this.fb.taiTep(d.url, d.ten) : null;
      if (luu) ra.push({ text: kem, file: luu });
      else ra.push({ text: `${kem ? `${kem} ` : ''}[${ai} gửi ${TEN_DINH_KEM[d.loai] ?? 'tệp'}${d.ten ? ` "${d.ten}"` : ''}: ${d.url}]`.slice(0, 4000) });
    }
    return ra;
  }

  /** Ghi các tin chưa có. Trả về số tin đã thêm. */
  private async ghiTin(conversationId: string, tin: TinFbCu[]): Promise<number> {
    if (!tin.length) return 0;
    const daCo = new Set(
      (await this.prisma.message.findMany({ where: { externalMessageId: { in: tin.map((t) => `fb:${t.mid}`) } }, select: { externalMessageId: true } })).map((m) => m.externalMessageId),
    );
    // Tin hệ thống này đã gửi qua Messenger không lưu mã của Meta: so theo chiều, nội dung (hoặc cùng có tệp) và giờ.
    const tuGio = new Date(tin[0].thoiGian.getTime() - 5 * 60_000);
    const gan = await this.prisma.message.findMany({
      where: { conversationId, internal: false, senderType: { in: ['CUSTOMER', 'STAFF', 'AUTO', 'BOT'] }, createdAt: { gte: tuGio } },
      select: { text: true, createdAt: true, senderType: true, attachmentPath: true },
    });
    const trung = (t: TinFbCu) =>
      gan.some((g) => (g.senderType === 'CUSTOMER') === t.tuKhach && Math.abs(g.createdAt.getTime() - t.thoiGian.getTime()) < 3 * 60_000 && (t.text ? g.text === t.text : !!g.attachmentPath && t.tep.length > 0));
    let them = 0;
    for (const t of tin) {
      if (daCo.has(`fb:${t.mid}`) || trung(t)) continue;
      const cacTin = await this.thanhTin(t);
      const data = cacTin.map((x, i) => ({
        conversationId,
        senderType: t.tuKhach ? ('CUSTOMER' as const) : ('STAFF' as const),
        ...(t.tuKhach ? {} : { staffLabel: 'Trang Facebook' }),
        text: x.text,
        externalMessageId: `fb:${t.mid}${i ? `:${i}` : ''}`,
        // Nhiều tệp trong một tin: cách nhau 1 ms để giữ thứ tự.
        createdAt: new Date(t.thoiGian.getTime() + i),
        ...(x.file ? { attachmentPath: x.file.path, attachmentType: x.file.type, attachmentName: x.file.name, attachmentSize: x.file.size } : {}),
      }));
      const r = await this.prisma.message.createMany({ data, skipDuplicates: true });
      them += r.count;
      if (r.count) await savePhoneFromImportedMessages(this.prisma, this.realtime, conversationId, data);
    }
    if (them) {
      this.realtime.emit('conversation:update', { id: conversationId });
      this.realtime.emit('message:new', { conversationId });
    }
    return them;
  }

  /** Đưa giờ và dòng xem trước của danh sách về tin mới nhất (chỉ khi mới hơn giá trị đang có). */
  private async capNhatTomTat(conversationId: string) {
    const cuoi = await this.prisma.message.findFirst({ where: { conversationId, internal: false, isAvailable: true }, orderBy: { createdAt: 'desc' }, select: { text: true, createdAt: true } });
    const c = await this.prisma.conversation.findUnique({ where: { id: conversationId }, select: { lastMessageAt: true } });
    if (cuoi && c && cuoi.createdAt > c.lastMessageAt) {
      await this.prisma.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: cuoi.createdAt, lastMessagePreview: tomTat(cuoi.text || '[Tệp đính kèm]') } });
    }
  }
}

@Roles(Role.ADMIN)
@Controller('channel-settings/facebook')
export class FacebookImportController {
  constructor(private sync: FacebookSyncService) {}

  /** Bắt đầu lấy hội thoại cũ (chạy nền), có thể chọn khoảng ngày. Chỉ ADMIN. */
  @Post('import-old')
  @HttpCode(200)
  batDau(@Body() dto: NhapFbDto) {
    return this.sync.batDau(dto);
  }

  @Post('import-stop')
  @HttpCode(200)
  dung() {
    return this.sync.dung();
  }

  @Get('import-status')
  tienDo() {
    return this.sync.layTienDo();
  }
}
