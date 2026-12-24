import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import sharp from 'sharp';
import { ANH_TOI_DA_DIEM_ANH, xepHangAnh } from '../common/anh';
import { AuthUser } from '../auth/auth.decorators';
import { catChu, chaoKhach, KHUNG_FACEBOOK_MS, linkBaiHopLe, loiNoiDung, lyDoKhongGui, NGAY_QUAN_TAM, SO_BAI_TOI_DA, SO_KHACH_TOI_DA, tachTinTruyenThong, TEN_GOI_TOI_DA, tiLeQuanTam, tinBaiViet, type KenhGui } from '../common/broadcast';
import { khoaTimKiem } from '../common/text';
import { locHoiThoai, phamViPhong } from '../common/scope';
import { FacebookService } from '../channels/facebook.service';
import { ZaloService } from '../channels/zalo.service';
import { Channel, Prisma, Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AttachmentsService, type TepChuanBi, type TepDaLuu } from '../storage/attachments.service';

type AnhDaLuu = { imagePath: string | null; imageType: string | null; imageName: string | null; imageSize: number | null };

/** Giãn cách giữa 2 khách, tránh bị Zalo / Facebook coi là spam và không làm nghẽn máy chủ. */
const GIAN_CACH_MS = 300;
const ZALO_ANH_TOI_DA = 1024 * 1024;

/**
 * Gửi quảng cáo đồng loạt (2026-11-30). Chạy nền ngay trong tiến trình backend, từng khách một; kết quả từng khách lưu ở
 * `broadcast_recipients`. Máy chủ khởi động lại giữa chừng thì các khách chưa gửi được đánh dấu lỗi (không tự gửi lại để tránh gửi trùng).
 */
@Injectable()
export class BroadcastsService implements OnModuleInit {
  private log = new Logger('Broadcasts');
  constructor(private prisma: PrismaService, private realtime: RealtimeGateway, private tep: AttachmentsService, private zalo: ZaloService, private fb?: FacebookService) {}

  async onModuleInit() {
    try {
      const dang = await this.prisma.broadcast.findMany({ where: { status: 'RUNNING' }, select: { id: true } });
      for (const b of dang) {
        await this.prisma.broadcastRecipient.updateMany({ where: { broadcastId: b.id, status: 'PENDING' }, data: { status: 'FAILED', error: 'Máy chủ khởi động lại khi đang gửi, chưa gửi tới khách này' } });
        await this.demLai(b.id, true);
      }
    } catch (e) {
      this.log.warn(`Không dọn được lần gửi dở: ${(e as Error).message}`);
    }
  }

  private pham(user: AuthUser): Prisma.ConversationWhereInput {
    return user.role === Role.DEPT_ADMIN ? locHoiThoai(phamViPhong(user)) : {};
  }

  /** Danh sách khách để chọn: mọi hội thoại còn hiện (trong phạm vi phòng với admin phòng), khách nhắn gần nhất lên đầu. */
  async khachNhan(user: AuthUser, q: { channel?: Channel; search?: string; skip?: number; take?: number; sendable?: string }) {
    const tu = khoaTimKiem(q.search ?? '');
    const bayGio = new Date();
    const where: Prisma.ConversationWhereInput = {
      ...this.pham(user),
      isAvailable: true,
      ...(q.channel ? { channel: q.channel } : {}),
      ...(tu.length ? { customer: { AND: tu.map((t) => ({ searchText: { contains: t } })) } } : {}),
    };
    // Khách Facebook quá 24 giờ không gửi được (cùng quy tắc với `lyDoKhongGui`).
    const guiDuoc: Prisma.ConversationWhereInput = {
      AND: [where, { NOT: { channel: 'FACEBOOK', OR: [{ lastCustomerMessageAt: null }, { lastCustomerMessageAt: { lt: new Date(bayGio.getTime() - KHUNG_FACEBOOK_MS) } }] } }],
    };
    const skip = q.skip ?? 0;
    const take = q.take ?? 30;
    const [rows, total, sendable] = await Promise.all([
      this.prisma.conversation.findMany({
        where: q.sendable === '1' ? guiDuoc : where,
        orderBy: [{ lastCustomerMessageAt: { sort: 'desc', nulls: 'last' } }, { lastMessageAt: 'desc' }, { id: 'asc' }],
        skip,
        take,
        select: { id: true, channel: true, lastCustomerMessageAt: true, lastMessageAt: true, customer: { select: { id: true, name: true, phone: true, avatarUrl: true } } },
      }),
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.count({ where: guiDuoc }),
    ]);
    const items = rows.map((c) => ({ ...c, blockedReason: lyDoKhongGui(c.channel as KenhGui, c.lastCustomerMessageAt, bayGio) }));
    return { items, total, sendable, hasMore: skip + rows.length < (q.sendable === '1' ? sendable : total) };
  }

  /**
   * `templateImageId`: dùng lại ảnh của mẫu đã lưu (không tải ảnh mới). Sau khi tạo lần gửi, nội dung luôn được lưu thành mẫu
   * (chủ dự án chốt 2026-11-30); trùng chữ và ảnh với mẫu có sẵn thì chỉ tăng số lần dùng.
   */
  async tao(user: AuthUser, dto: { text: string; conversationIds: string[]; templateImageId?: string }, file?: { buffer: Buffer; originalname?: string }) {
    const ids = [...new Set(dto.conversationIds)];
    const anhMau = !file && dto.templateImageId ? await this.anhCuaMau(dto.templateImageId) : null;
    const loi = loiNoiDung(dto.text ?? '', !!file || !!anhMau, ids.length);
    if (loi) throw new BadRequestException(loi);
    let anh: TepChuanBi | null = file ? await this.tep.chuanBi(file) : null;
    if (anh && !anh.anh) throw new BadRequestException('Chỉ gửi kèm được ảnh (JPG, PNG, WebP)');
    if (anhMau) anh = await this.tep.docAnh(anhMau.imagePath!, anhMau.imageType!, anhMau.imageName ?? 'anh.jpg');
    const convs = await this.prisma.conversation.findMany({
      where: { id: { in: ids }, isAvailable: true, ...this.pham(user) },
      select: { id: true, channel: true, lastCustomerMessageAt: true, customer: { select: { name: true } } },
    });
    if (convs.length !== ids.length) throw new BadRequestException('Có khách không còn trong danh sách, bạn tải lại trang rồi chọn lại');
    const bayGio = new Date();
    const chan = convs.find((c) => lyDoKhongGui(c.channel as KenhGui, c.lastCustomerMessageAt, bayGio));
    if (chan) throw new BadRequestException(`Không gửi được cho ${chan.customer.name}: ${lyDoKhongGui(chan.channel as KenhGui, chan.lastCustomerMessageAt, bayGio)}`);
    const luu: AnhDaLuu | null = anhMau ?? (anh ? this.cotAnh(await this.tep.luuDaChuanBi(anh)) : null);
    const b = await this.prisma.broadcast.create({
      data: {
        createdById: user.id,
        createdByName: user.fullName,
        text: dto.text.trim(),
        total: convs.length,
        ...(luu ?? {}),
        recipients: { create: convs.map((c) => ({ conversationId: c.id, customerName: c.customer.name, channel: c.channel })) },
      },
      select: { id: true, total: true },
    });
    try {
      await this.ghiMau(user, dto.text.trim(), luu, true);
    } catch (e) {
      this.log.warn(`Không tự lưu được mẫu quảng cáo: ${(e as Error).message}`);
    }
    // Không chờ: trả ngay cho giao diện, gửi chạy nền.
    void this.xuLy(b.id, anh).catch((e: Error) => this.log.error(`Lần gửi ${b.id} dừng vì lỗi: ${e.message}`));
    return { id: b.id, total: b.total };
  }

  /** Ảnh cho Zalo: JPG tối đa 1 MB. */
  private async anhChoZalo(anh: TepChuanBi | Buffer): Promise<Buffer> {
    const goc = Buffer.isBuffer(anh) ? anh : anh.data;
    const ra = await xepHangAnh(async () => {
      for (const [canh, chatLuong] of [[1600, 82], [1280, 72], [1024, 65], [800, 60]] as const) {
        const nen = await sharp(goc, { limitInputPixels: ANH_TOI_DA_DIEM_ANH }).resize({ width: canh, height: canh, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: chatLuong }).toBuffer();
        if (nen.length <= ZALO_ANH_TOI_DA) return nen;
      }
      return null;
    });
    if (ra) return ra;
    throw new BadRequestException('Ảnh quá lớn để gửi qua Zalo (tối đa 1 MB)');
  }

  private async xuLy(id: string, anh: TepChuanBi | null) {
    const b = await this.prisma.broadcast.findUniqueOrThrow({ where: { id }, include: { recipients: { where: { status: 'PENDING' } } } });
    let anhZalo: { id: string | null; loi: string | null } | null = null;
    for (const r of b.recipients) {
      try {
        const conv = await this.prisma.conversation.findUnique({ where: { id: r.conversationId }, select: { customerId: true, channel: true } });
        if (!conv) throw new Error('Hội thoại không còn');
        if (conv.channel === 'ZALO') {
          if (anh && !anhZalo) {
            try {
              anhZalo = { id: await this.zalo.taiAnhLen(await this.anhChoZalo(anh), 'quang-cao.jpg', 'image/jpeg'), loi: null };
            } catch (e) {
              anhZalo = { id: null, loi: (e as Error).message };
            }
          }
          if (anhZalo?.loi) throw new Error(`Không tải được ảnh lên Zalo: ${anhZalo.loi}`);
          const dt = await this.prisma.customerIdentity.findFirst({ where: { customerId: conv.customerId, channel: 'ZALO' }, select: { externalId: true } });
          if (!dt) throw new Error('Không tìm thấy tài khoản Zalo của khách');
          await this.zalo.guiTruyenThong(dt.externalId, { ...tachTinTruyenThong(b.text), anhId: anhZalo?.id });
        } else if (conv.channel === 'FACEBOOK') {
          if (!this.fb) throw new Error('Máy chủ chưa bật kênh Facebook');
          const dt = await this.prisma.customerIdentity.findFirst({ where: { customerId: conv.customerId, channel: 'FACEBOOK' }, select: { externalId: true } });
          if (!dt) throw new Error('Không tìm thấy tài khoản Messenger của khách');
          if (anh) await this.fb.guiTep(dt.externalId, anh, b.text);
          else await this.fb.guiTin(dt.externalId, b.text);
        }
        // Web / App: tin nhân viên, khung chat của khách tự lấy về (như tin nhân viên trả lời thường). Không đổi người phụ trách,
        // không chuyển hội thoại sang chế độ nhân viên, không đẩy hội thoại lên đầu hộp thư.
        const m = await this.prisma.message.create({
          data: {
            conversationId: r.conversationId,
            senderType: 'STAFF',
            staffId: b.createdById,
            staffLabel: `${b.createdByName} · Quảng cáo`,
            text: b.text,
            ...(b.imagePath ? { attachmentPath: b.imagePath, attachmentType: b.imageType, attachmentName: b.imageName, attachmentSize: b.imageSize } : {}),
          },
          select: { id: true },
        });
        await this.prisma.broadcastRecipient.update({ where: { id: r.id }, data: { status: 'SENT', messageId: m.id, sentAt: new Date() } });
        this.realtime.emit('message:new', { conversationId: r.conversationId });
      } catch (e) {
        await this.prisma.broadcastRecipient.update({ where: { id: r.id }, data: { status: 'FAILED', error: (e as Error).message.slice(0, 500) } });
      }
      await this.demLai(id, false);
      await new Promise((ok) => setTimeout(ok, GIAN_CACH_MS));
    }
    await this.demLai(id, true);
    this.log.log(`Gửi quảng cáo ${id} xong`);
  }

  /**
   * Gửi bài viết Zalo cho khách (2026-12-08). Giao diện đã giữ 10 giây để sale thu hồi rồi mới gọi API này, nên ở đây gửi luôn.
   * - `card`: Zalo gửi mỗi bài một tin truyền thông (ảnh bìa, tiêu đề, mô tả, nút "Xem bài viết"), lời chào nằm ở tin đầu. Trừ hạn mức gói OA.
   * - `link`: Zalo gửi một tin tư vấn gồm lời chào và link từng bài (miễn phí trong 48 giờ từ lần khách tương tác cuối).
   * Facebook, Web, App luôn là tin chữ có link. Tin lưu trong hội thoại là bản chữ có link nên khung chat hiện thẻ xem trước của link.
   */
  async guiBai(
    user: AuthUser,
    dto: { articles: { id: string; title: string; link: string }[]; conversationIds: string[]; greeting?: string; mode: 'card' | 'link'; names?: Record<string, unknown> },
  ) {
    const ids = [...new Set(dto.conversationIds)];
    if (!ids.length) throw new BadRequestException('Chọn ít nhất 1 khách');
    if (ids.length > SO_KHACH_TOI_DA) throw new BadRequestException(`Mỗi lần gửi tối đa ${SO_KHACH_TOI_DA} khách`);
    const bai = [...new Map(dto.articles.map((b) => [b.id, b])).values()];
    if (!bai.length || bai.length > SO_BAI_TOI_DA) throw new BadRequestException(`Chọn từ 1 đến ${SO_BAI_TOI_DA} bài viết`);
    if (bai.some((b) => !linkBaiHopLe(b.link))) throw new BadRequestException('Có bài chưa có link Zalo hợp lệ (bài đang chờ duyệt chưa gửi được)');
    const tenGoi = new Map<string, string>();
    for (const [k, v] of Object.entries(dto.names ?? {})) {
      if (typeof v !== 'string' || v.length > TEN_GOI_TOI_DA) throw new BadRequestException(`Tên gọi tối đa ${TEN_GOI_TOI_DA} ký tự`);
      tenGoi.set(k, v);
    }
    const convs = await this.prisma.conversation.findMany({
      where: { id: { in: ids }, isAvailable: true, ...this.pham(user) },
      select: { id: true, channel: true, lastCustomerMessageAt: true, customer: { select: { name: true } } },
    });
    if (convs.length !== ids.length) throw new BadRequestException('Có khách không còn trong danh sách, bạn tải lại trang rồi chọn lại');
    const bayGio = new Date();
    const chan = convs.find((c) => lyDoKhongGui(c.channel as KenhGui, c.lastCustomerMessageAt, bayGio));
    if (chan) throw new BadRequestException(`Không gửi được cho ${chan.customer.name}: ${lyDoKhongGui(chan.channel as KenhGui, chan.lastCustomerMessageAt, bayGio)}`);
    const mau = (dto.greeting ?? '').trim();
    const ds = bai.map((b) => ({ ...b, title: catChu(b.title, 200) || '(Không có tiêu đề)' }));
    const b = await this.prisma.broadcast.create({
      data: {
        createdById: user.id,
        createdByName: user.fullName,
        // Lịch sử gửi hiện nội dung này: lời chào mẫu (còn {tên khách}) và danh sách bài.
        text: tinBaiViet(mau, ds),
        total: convs.length,
        recipients: { create: convs.map((c) => ({ conversationId: c.id, customerName: c.customer.name, channel: c.channel })) },
      },
      select: { id: true, total: true },
    });
    const goi = new Map(convs.map((c) => [c.id, tenGoi.get(c.id) ?? c.customer.name]));
    void this.xuLyBai(b.id, { bai: ds, mau, mode: dto.mode, goi }).catch((e: Error) => this.log.error(`Gửi bài viết ${b.id} dừng vì lỗi: ${e.message}`));
    return { id: b.id, total: b.total };
  }

  private async xuLyBai(id: string, viec: { bai: { id: string; title: string; link: string }[]; mau: string; mode: 'card' | 'link'; goi: Map<string, string> }) {
    const b = await this.prisma.broadcast.findUniqueOrThrow({ where: { id }, include: { recipients: { where: { status: 'PENDING' } } } });
    // Thẻ Zalo cần mô tả và ảnh bìa: đọc chi tiết bài và tải ảnh lên Zalo một lần cho cả lần gửi, chỉ khi có khách Zalo.
    let the: { tieuDe: string; moTa: string; anhId: string | null; link: string }[] | null = null;
    const chuanBiThe = async () => {
      if (the) return the;
      the = [];
      for (const x of viec.bai) {
        let moTa = '';
        let anhId: string | null = null;
        try {
          const ct = await this.zalo.layChiTietBai(x.id);
          moTa = ct.description;
          const bia = ct.cover ? await this.zalo.taiAnhBia(ct.cover) : null;
          if (bia) anhId = await this.zalo.taiAnhLen(await this.anhChoZalo(bia), 'bai-viet.jpg', 'image/jpeg');
        } catch (e) {
          this.log.warn(`Không chuẩn bị được thẻ bài ${x.id}, gửi không ảnh: ${(e as Error).message}`);
        }
        the.push({ tieuDe: catChu(x.title, 100), moTa: catChu(moTa, 300), anhId, link: x.link });
      }
      return the;
    };
    for (const r of b.recipients) {
      try {
        const conv = await this.prisma.conversation.findUnique({ where: { id: r.conversationId }, select: { customerId: true, channel: true } });
        if (!conv) throw new Error('Hội thoại không còn');
        const chao = viec.mau ? chaoKhach(viec.mau, viec.goi.get(r.conversationId) ?? r.customerName) : '';
        const chu = tinBaiViet(chao, viec.bai);
        if (conv.channel === 'ZALO') {
          const dt = await this.prisma.customerIdentity.findFirst({ where: { customerId: conv.customerId, channel: 'ZALO' }, select: { externalId: true } });
          if (!dt) throw new Error('Không tìm thấy tài khoản Zalo của khách');
          if (viec.mode === 'card') {
            const ds = await chuanBiThe();
            for (const [i, t] of ds.entries()) {
              const noiDung = i === 0 && chao ? `${chao}${t.moTa ? `\n${t.moTa}` : ''}`.slice(0, 1000) : t.moTa;
              await this.zalo.guiTruyenThong(dt.externalId, { tieuDe: t.tieuDe, noiDung, anhId: t.anhId, nut: { ten: 'Xem bài viết', link: t.link } });
            }
          } else await this.zalo.guiTin(dt.externalId, chu);
        } else if (conv.channel === 'FACEBOOK') {
          if (!this.fb) throw new Error('Máy chủ chưa bật kênh Facebook');
          const dt = await this.prisma.customerIdentity.findFirst({ where: { customerId: conv.customerId, channel: 'FACEBOOK' }, select: { externalId: true } });
          if (!dt) throw new Error('Không tìm thấy tài khoản Messenger của khách');
          await this.fb.guiTin(dt.externalId, chu);
        }
        const m = await this.prisma.message.create({
          data: { conversationId: r.conversationId, senderType: 'STAFF', staffId: b.createdById, staffLabel: `${b.createdByName} · Bài viết Zalo`, text: chu },
          select: { id: true },
        });
        await this.prisma.broadcastRecipient.update({ where: { id: r.id }, data: { status: 'SENT', messageId: m.id, sentAt: new Date() } });
        this.realtime.emit('message:new', { conversationId: r.conversationId });
      } catch (e) {
        await this.prisma.broadcastRecipient.update({ where: { id: r.id }, data: { status: 'FAILED', error: (e as Error).message.slice(0, 500) } });
      }
      await this.demLai(id, false);
      await new Promise((ok) => setTimeout(ok, GIAN_CACH_MS));
    }
    await this.demLai(id, true);
    this.log.log(`Gửi bài viết ${id} xong`);
  }

  private async demLai(id: string, xong: boolean) {
    const dem = await this.prisma.broadcastRecipient.groupBy({ by: ['status'], where: { broadcastId: id }, _count: { _all: true } });
    const so = (s: string) => dem.find((d) => d.status === s)?._count._all ?? 0;
    await this.prisma.broadcast.update({ where: { id }, data: { sent: so('SENT'), failed: so('FAILED'), ...(xong ? { status: 'DONE', finishedAt: new Date() } : {}) } });
  }

  /** Các lần gửi gần đây (mọi người thấy, để không gửi trùng cho khách). */
  async danhSach() {
    const ds = await this.prisma.broadcast.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, createdByName: true, text: true, imageName: true, status: true, total: true, sent: true, failed: true, createdAt: true, finishedAt: true },
    });
    const dem = await this.demQuanTam(ds.map((b) => b.id));
    return ds.map((b) => ({ ...b, interested: dem.get(b.id) ?? 0, interestRate: tiLeQuanTam(dem.get(b.id) ?? 0, b.sent) }));
  }

  /**
   * Số khách nhắn lại trong NGAY_QUAN_TAM ngày sau khi nhận, theo từng lần gửi. Chỉ đọc tin của đúng các hội thoại đã nhận
   * (chỉ mục `messages(conversationId, createdAt)`), không quét cả bảng tin nhắn.
   */
  private async demQuanTam(ids: string[]): Promise<Map<string, number>> {
    if (!ids.length) return new Map();
    const rows = await this.prisma.$queryRaw<{ id: string; n: number }[]>`
      SELECT r."broadcastId" AS id, COUNT(*)::int AS n
      FROM broadcast_recipients r
      WHERE r."broadcastId" = ANY(${ids}::text[]) AND r.status = 'SENT' AND r."sentAt" IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM messages m
          WHERE m."conversationId" = r."conversationId" AND m."senderType" = 'CUSTOMER'
            AND m."createdAt" > r."sentAt" AND m."createdAt" <= r."sentAt" + make_interval(days => ${NGAY_QUAN_TAM}::int)
        )
      GROUP BY r."broadcastId"`;
    return new Map(rows.map((r) => [r.id, r.n]));
  }

  private cotAnh(t: TepDaLuu): AnhDaLuu {
    return { imagePath: t.path, imageType: t.type, imageName: t.name, imageSize: t.size };
  }

  private async anhCuaMau(id: string): Promise<AnhDaLuu> {
    const m = await this.prisma.broadcastTemplate.findUnique({ where: { id }, select: { imagePath: true, imageType: true, imageName: true, imageSize: true } });
    if (!m?.imagePath || !m.imageType) throw new BadRequestException('Mẫu này không còn ảnh, bạn chọn lại ảnh nhé');
    return m;
  }

  /** Trùng chữ và ảnh với mẫu có sẵn thì đưa mẫu đó lên đầu (và tăng lượt dùng khi gửi), không tạo bản trùng. */
  private async ghiMau(user: AuthUser, text: string, anh: AnhDaLuu | null, daGui: boolean) {
    const trung = await this.prisma.broadcastTemplate.findFirst({ where: { text, imagePath: anh?.imagePath ?? null }, select: { id: true } });
    const dung = daGui ? { useCount: { increment: 1 }, lastUsedAt: new Date() } : {};
    if (trung) return this.prisma.broadcastTemplate.update({ where: { id: trung.id }, data: { ...dung, updatedAt: new Date() }, select: { id: true } });
    return this.prisma.broadcastTemplate.create({
      data: { createdById: user.id, createdByName: user.fullName, text, ...(anh ?? {}), ...(daGui ? { useCount: 1, lastUsedAt: new Date() } : {}) },
      select: { id: true },
    });
  }

  /** Mẫu quảng cáo dùng chung cả công ty, mới dùng / mới lưu lên đầu. */
  async mauDanhSach(user: AuthUser) {
    const rows = await this.prisma.broadcastTemplate.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 200,
      select: { id: true, createdById: true, createdByName: true, text: true, imageType: true, imageName: true, imagePath: true, useCount: true, lastUsedAt: true, createdAt: true, updatedAt: true },
    });
    return rows.map(({ imagePath, ...m }) => ({
      ...m,
      image: imagePath && m.imageType ? { url: this.tep.link(m.id), name: m.imageName ?? 'anh' } : null,
      canDelete: this.duocXoaMau(user, m.createdById),
    }));
  }

  /** "Lưu mẫu" khi chưa chọn khách. */
  async luuMau(user: AuthUser, dto: { text: string; templateImageId?: string }, file?: { buffer: Buffer; originalname?: string }) {
    const anhMau = !file && dto.templateImageId ? await this.anhCuaMau(dto.templateImageId) : null;
    const loi = loiNoiDung(dto.text ?? '', !!file || !!anhMau, 1);
    if (loi) throw new BadRequestException(loi);
    let luu: AnhDaLuu | null = anhMau;
    if (file) {
      const anh = await this.tep.chuanBi(file);
      if (!anh.anh) throw new BadRequestException('Chỉ lưu kèm được ảnh (JPG, PNG, WebP)');
      luu = this.cotAnh(await this.tep.luuDaChuanBi(anh));
    }
    return this.ghiMau(user, dto.text.trim(), luu, false);
  }

  private duocXoaMau(user: AuthUser, createdById: string | null) {
    return user.id === createdById || user.role === Role.ADMIN || user.role === Role.DEPT_ADMIN;
  }

  /** Người tạo, admin toàn quyền, admin phòng xoá được. Ảnh chỉ xoá khi không còn tin / lần gửi / mẫu nào dùng. */
  async xoaMau(user: AuthUser, id: string) {
    const m = await this.prisma.broadcastTemplate.findUnique({ where: { id }, select: { createdById: true, imagePath: true } });
    if (!m) throw new NotFoundException('Không tìm thấy mẫu này');
    if (!this.duocXoaMau(user, m.createdById)) throw new ForbiddenException('Chỉ người tạo mẫu hoặc admin được xoá');
    await this.prisma.broadcastTemplate.delete({ where: { id } });
    if (m.imagePath) {
      const [tin, gui, mau] = await Promise.all([
        this.prisma.message.count({ where: { attachmentPath: m.imagePath } }),
        this.prisma.broadcast.count({ where: { imagePath: m.imagePath } }),
        this.prisma.broadcastTemplate.count({ where: { imagePath: m.imagePath } }),
      ]);
      if (tin + gui + mau === 0) await this.tep.xoaTep(m.imagePath);
    }
    return { ok: true };
  }

  async chiTiet(id: string) {
    const b = await this.prisma.broadcast.findUnique({
      where: { id },
      select: {
        id: true, createdByName: true, text: true, imageName: true, status: true, total: true, sent: true, failed: true, createdAt: true, finishedAt: true,
        recipients: { orderBy: [{ status: 'asc' }, { customerName: 'asc' }], select: { id: true, conversationId: true, customerName: true, channel: true, status: true, error: true, sentAt: true } },
      },
    });
    if (!b) throw new NotFoundException('Không tìm thấy lần gửi này');
    // Lần đầu khách nhắn lại trong khung quan tâm, kèm câu khách nói để sale xem nhanh.
    const traLoi = await this.prisma.$queryRaw<{ id: string; at: Date; text: string | null }[]>`
      SELECT r.id, m."createdAt" AS at, m.text
      FROM broadcast_recipients r
      JOIN LATERAL (
        SELECT m."createdAt", m.text FROM messages m
        WHERE m."conversationId" = r."conversationId" AND m."senderType" = 'CUSTOMER'
          AND m."createdAt" > r."sentAt" AND m."createdAt" <= r."sentAt" + make_interval(days => ${NGAY_QUAN_TAM}::int)
        ORDER BY m."createdAt" ASC LIMIT 1
      ) m ON true
      WHERE r."broadcastId" = ${id} AND r.status = 'SENT' AND r."sentAt" IS NOT NULL`;
    const theoId = new Map(traLoi.map((t) => [t.id, t]));
    const recipients = b.recipients.map((r) => ({ ...r, repliedAt: theoId.get(r.id)?.at ?? null, replyText: theoId.get(r.id)?.text?.slice(0, 200) ?? null }));
    return { ...b, recipients, interested: theoId.size, interestRate: tiLeQuanTam(theoId.size, b.sent), interestDays: NGAY_QUAN_TAM };
  }
}
