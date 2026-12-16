import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { htmlSangChu, moTaTuNoiDung } from '../common/bai-viet-zalo';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { randomBytes } from 'crypto';
import sharp from 'sharp';
import { GIOI_HAN_TEP_TOI_DA } from '../common/attachments';
import { giaiMa, maHoa } from '../common/secret-box';
import { AttachmentsService, nenJpeg, type TepDaLuu } from '../storage/attachments.service';

import { chuanHoaChatGanDay, chuanHoaLichSu, daQuaMoc, taoPkce, type ChatGanDay, type TinLichSu } from '../common/zalo';
import { PrismaService } from '../prisma/prisma.service';

/** Ảnh gửi qua `/v2.0/oa/upload/image` của Zalo: tối đa 1 MB. */
const ANH_ZALO_TOI_DA = 1024 * 1024;

const OAUTH = 'https://oauth.zaloapp.com/v4/oa';
const OPENAPI = 'https://openapi.zalo.me';
const HAN_STATE_MS = 10 * 60_000;
/** Chữ trên thẻ xin thông tin Zalo; cũng là nội dung tin hiện trong khung chat trang quản trị. */
export const THE_XIN_SDT = { title: 'BenThanh Tourist xin thông tin liên hệ', subtitle: 'Anh/chị bấm chia sẻ để tư vấn viên gọi lại và giữ chỗ tour nhanh hơn ạ.' };
const TRUOC_HAN_MS = 20 * 60_000; // Làm mới token khi còn dưới 20 phút (access token Zalo sống ngắn, có thể chỉ 15 phút)

type Tokens = { access_token?: string; refresh_token?: string; expires_in?: string | number; error?: number; error_name?: string; error_reason?: string; message?: string };

/**
 * Kết nối Zalo OA: lấy/làm mới token qua OAuth, gửi tin cho khách, đọc hồ sơ khách.
 * Địa chỉ và tên trường theo mô tả của Zalo ở nguồn bên thứ ba, chưa đối chiếu tài liệu chính thức:
 * lỗi thật từ Zalo được ghi vào log và trả về nguyên văn để dễ sửa.
 */
@Injectable()
export class ZaloService {
  private log = new Logger('Zalo');
  private dangLamMoi: Promise<void> | null = null;
  private cho = new Map<string, { verifier: string; het: number }>();
  /** Lỗi token gần nhất (làm mới thất bại, Zalo báo token hỏng) để trang Kênh kết nối cảnh báo admin. Giữ trong bộ nhớ. */
  private loiToken: { luc: string; lyDo: string } | null = null;
  /** Số lần gửi tin sang Zalo bị lỗi trong ngày (giờ Việt Nam), giữ trong bộ nhớ, khởi động lại thì về 0. */
  private guiLoi = { ngay: '', so: 0 };

  constructor(private prisma: PrismaService, private config: ConfigService, private tep: AttachmentsService) {}

  /**
   * Tải ảnh/PDF khách gửi từ link của Zalo (link có thể hết hạn nên lưu về máy chủ ngay).
   * Không tải được, quá lớn hoặc không phải ảnh/PDF thì trả null để nơi gọi ghi dòng chữ thay thế.
   */
  async taiTep(url: string, ten?: string | null): Promise<TepDaLuu | null> {
    try {
      // Một số máy chủ ảnh của Zalo từ chối yêu cầu không giống trình duyệt: gửi kèm User-Agent và Accept.
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BTTChatAdmin/1.0)', Accept: 'image/*,application/pdf,*/*;q=0.8' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const lon = Number(r.headers.get('content-length') ?? 0);
      if (lon > GIOI_HAN_TEP_TOI_DA) throw new Error('quá lớn');
      const buffer = Buffer.from(await r.arrayBuffer());
      if (buffer.length > GIOI_HAN_TEP_TOI_DA) throw new Error('quá lớn');
      // Tệp từ Zalo (sticker, ảnh động) có thể là GIF: nhận luôn.
      return await this.tep.luu({ buffer, originalname: ten ?? undefined }, { choGif: true });
    } catch (e) {
      this.log.warn(`Không lưu được tệp từ Zalo (${new URL(url).hostname}): ${(e as Error).message}`);
      return null;
    }
  }

  /**
   * Tải ảnh bìa bài viết (link do Zalo trả ở `getdetail`, không phải link người dùng nhập) để làm ảnh banner tin truyền thông.
   * Lỗi thì trả null, tin vẫn gửi nhưng không có ảnh.
   */
  async taiAnhBia(url: string): Promise<Buffer | null> {
    try {
      if (!url.startsWith('https://')) return null;
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BTTChatAdmin/1.0)', Accept: 'image/*' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      if (!(r.headers.get('content-type') ?? '').startsWith('image/')) throw new Error('không phải ảnh');
      const buffer = Buffer.from(await r.arrayBuffer());
      if (buffer.length > GIOI_HAN_TEP_TOI_DA) throw new Error('quá lớn');
      return buffer;
    } catch (e) {
      this.log.warn(`Không tải được ảnh bìa bài viết: ${(e as Error).message}`);
      return null;
    }
  }

  private khoa() {
    const k = this.config.get<string>('ENCRYPTION_KEY');
    if (!k || k.length < 32) throw new BadRequestException('Máy chủ chưa cấu hình ENCRYPTION_KEY');
    return k;
  }

  /** Địa chỉ gốc của trang (cùng tên miền với giao diện). */
  goc() {
    return (this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3002').split(',')[0].trim().replace(/\/$/, '');
  }
  diaChiWebhook() { return `${this.goc()}/api/v1/webhooks/zalo`; }
  diaChiCallback() { return `${this.goc()}/api/v1/channel-settings/zalo/callback`; }

  async doc(): Promise<Record<string, string>> {
    const k = this.config.get<string>('ENCRYPTION_KEY') ?? '';
    if (k.length < 32) return {};
    const dong = await this.prisma.channelSecret.findMany({ where: { channel: 'ZALO' } });
    const ra: Record<string, string> = {};
    for (const d of dong) {
      const v = giaiMa(d.valueEnc, k);
      if (v !== null) ra[d.name] = v;
    }
    return ra;
  }

  private async ghi(gia: Record<string, string>, nguoiId?: string) {
    const k = this.khoa();
    await this.prisma.$transaction(
      Object.entries(gia).filter(([, v]) => v).map(([name, v]) => {
        const valueEnc = maHoa(v, k);
        return this.prisma.channelSecret.upsert({
          where: { channel_name: { channel: 'ZALO', name } },
          create: { channel: 'ZALO', name, valueEnc, updatedById: nguoiId },
          update: { valueEnc, updatedById: nguoiId },
        });
      }),
    );
  }

  /** Bước 1: link để quản trị viên OA bấm đồng ý cấp quyền. */
  async taoLinkCapQuyen() {
    const c = await this.doc();
    if (!c.appId) throw new BadRequestException('Chưa nhập App ID Zalo');
    const { verifier, challenge } = taoPkce();
    const state = randomBytes(24).toString('hex');
    const bay = Date.now();
    for (const [s, v] of this.cho) if (v.het < bay) this.cho.delete(s);
    this.cho.set(state, { verifier, het: bay + HAN_STATE_MS });
    const q = new URLSearchParams({ app_id: c.appId, redirect_uri: this.diaChiCallback(), code_challenge: challenge, code_challenge_method: 'S256', state });
    return `${OAUTH}/permission?${q}`;
  }

  /** Bước 2: Zalo quay về kèm `code`; đổi lấy access token và refresh token rồi lưu mã hoá. */
  async doiMaLayToken(code: string, state: string, oaId?: string) {
    const phien = this.cho.get(state);
    this.cho.delete(state);
    if (!phien || phien.het < Date.now()) throw new BadRequestException('Phiên kết nối đã hết hạn, bấm "Kết nối với Zalo" lại');
    const c = await this.doc();
    if (!c.appId || !c.appSecret) throw new BadRequestException('Chưa nhập App ID và khoá bí mật của ứng dụng');
    const t = await this.goiToken({ app_id: c.appId, code, grant_type: 'authorization_code', code_verifier: phien.verifier }, c.appSecret);
    await this.luuToken(t, oaId);
  }

  /** Làm mới token. Refresh token của Zalo đổi mỗi lần dùng nên phải lưu lại ngay, và không chạy hai lần cùng lúc. */
  lamMoiToken(): Promise<void> {
    if (!this.dangLamMoi) {
      this.dangLamMoi = this.lamMoiThat().finally(() => { this.dangLamMoi = null; });
    }
    return this.dangLamMoi;
  }

  private async lamMoiThat() {
    const c = await this.doc();
    if (!c.appId || !c.appSecret || !c.refreshToken) throw new BadRequestException('Chưa có refresh token Zalo');
    const t = await this.goiToken({ app_id: c.appId, refresh_token: c.refreshToken, grant_type: 'refresh_token' }, c.appSecret);
    await this.luuToken(t);
  }

  private async goiToken(body: Record<string, string>, appSecret: string): Promise<Tokens> {
    let t: Tokens;
    try {
      const r = await fetch(`${OAUTH}/access_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', secret_key: appSecret },
        body: new URLSearchParams(body),
        signal: AbortSignal.timeout(15_000),
      });
      t = (await r.json()) as Tokens;
    } catch (e) {
      this.log.error(`Gọi Zalo lấy token lỗi mạng: ${(e as Error).message}`);
      throw new BadRequestException('Không kết nối được tới Zalo, thử lại sau');
    }
    if (!t.access_token || !t.refresh_token) {
      this.log.error(`Zalo từ chối cấp token: ${JSON.stringify({ error: t.error, name: t.error_name, reason: t.error_reason, message: t.message })}`);
      throw new BadRequestException(`Zalo từ chối: ${t.error_reason ?? t.error_name ?? t.message ?? 'không rõ lý do'}`);
    }
    return t;
  }

  private async luuToken(t: Tokens, oaId?: string) {
    const giay = Number(t.expires_in) || 3600;
    await this.ghi({
      accessToken: t.access_token!,
      refreshToken: t.refresh_token!,
      accessTokenExpiresAt: String(Date.now() + giay * 1000),
      ...(oaId ? { oaId } : {}),
    });
    this.loiToken = null;
    this.log.log('Đã lưu token Zalo mới');
  }

  /** Mỗi 5 phút: token còn dưới 20 phút thì làm mới. Lỗi chỉ ghi log. */
  @Cron('*/5 * * * *')
  async tuLamMoi() {
    try {
      const c = await this.doc();
      if (!c.refreshToken || !c.appId || !c.appSecret) return;
      const het = Number(c.accessTokenExpiresAt);
      if (Number.isFinite(het) && het - Date.now() > TRUOC_HAN_MS) return;
      await this.lamMoiToken();
    } catch (e) {
      this.loiToken = { luc: new Date().toISOString(), lyDo: (e as Error).message };
      this.log.warn(`Tự làm mới token Zalo không được: ${(e as Error).message}`);
    }
  }

  /** Gọi OpenAPI; token hết hạn thì làm mới một lần rồi gọi lại. */
  private async goiApi(url: string, init: { method: 'GET' | 'POST'; body?: unknown }, thuLai = true): Promise<any> {
    const c = await this.doc();
    if (!c.accessToken) throw new BadRequestException('Zalo chưa được kết nối (thiếu access token)');
    const r = await fetch(url, {
      method: init.method,
      headers: { access_token: c.accessToken, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const j: any = await r.json().catch(() => ({}));
    // -216: access token hết hạn hoặc không hợp lệ.
    if (j?.error === -216 && thuLai && c.refreshToken) {
      await this.lamMoiToken();
      return this.goiApi(url, init, false);
    }
    if (j?.error) {
      if (j.error === -216) this.loiToken = { luc: new Date().toISOString(), lyDo: `Zalo từ chối token (lỗi -216): ${j.message ?? ''}`.trim() };
      if (url.includes('/message/')) {
        const ngay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
        this.guiLoi = this.guiLoi.ngay === ngay ? { ngay, so: this.guiLoi.so + 1 } : { ngay, so: 1 };
      }
      this.log.error(`Zalo báo lỗi ${j.error}: ${j.message ?? ''}`);
      throw new BadRequestException(`Zalo báo lỗi ${j.error}: ${j.message ?? 'không rõ'}`);
    }
    return j;
  }

  /** Tải tệp lên Zalo (multipart, trường `file`) để lấy mã dùng khi gửi. Tên API theo tài liệu Zalo, chưa kiểm chứng khi chạy thật. */
  private async taiLenZalo(loai: 'image' | 'file' | 'gif', data: Buffer, ten: string, mime: string): Promise<string> {
    const c = await this.doc();
    if (!c.accessToken) throw new BadRequestException('Zalo chưa được kết nối (thiếu access token)');
    const goi = async (token: string) => {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(data)], { type: mime }), ten);
      const r = await fetch(`${OPENAPI}/v2.0/oa/upload/${loai}`, { method: 'POST', headers: { access_token: token }, body: form, signal: AbortSignal.timeout(60_000) });
      return (await r.json().catch(() => ({}))) as any;
    };
    let j = await goi(c.accessToken);
    if (j?.error === -216 && c.refreshToken) {
      await this.lamMoiToken();
      j = await goi((await this.doc()).accessToken ?? '');
    }
    if (j?.error) throw new BadRequestException(`Zalo không nhận tệp (lỗi ${j.error}: ${j.message ?? 'không rõ'})`);
    const ma = loai === 'file' ? j?.data?.token : (j?.data?.attachment_id ?? (loai === 'gif' ? j?.data?.token : undefined));
    if (typeof ma !== 'string' || !ma) {
      this.log.warn(`Tải tệp lên Zalo: không thấy mã trong phản hồi, khoá: ${Object.keys(j?.data ?? {}).join(',')}`);
      throw new BadRequestException('Zalo không trả mã tệp, chưa gửi được');
    }
    return ma;
  }

  /**
   * Gửi ảnh (JPG/PNG tối đa 1 MB) hoặc PDF (tối đa 5 MB) cho khách qua tin tư vấn. Giới hạn theo tài liệu Zalo, chưa kiểm chứng.
   * Ảnh có chữ kèm thì gửi chung một tin; PDF có chữ kèm thì gửi chữ thành tin riêng sau tệp.
   */
  async guiTep(zaloUserId: string, tep: { data: Buffer; type: string; name: string; anh: boolean; linkGif?: string; zaloStickerId?: string }, chu: string): Promise<void> {
    // Sticker có sẵn của Zalo (admin gắn mã ở Kho sticker): gửi bằng mã, Zalo hiện ảnh động. Lỗi thì rơi xuống cách gửi GIF bên dưới.
    if (tep.zaloStickerId) {
      try {
        await this.goiApi(`${OPENAPI}/v3.0/oa/message/cs`, { method: 'POST', body: { recipient: { user_id: zaloUserId }, message: { attachment: {
          type: 'template', payload: { template_type: 'media', elements: [{ media_type: 'sticker', attachment_id: tep.zaloStickerId }] } } } } });
        this.log.log(`Zalo nhận sticker Zalo (mã ${tep.zaloStickerId})`);
        if (chu) await this.guiTin(zaloUserId, chu);
        return;
      } catch (e) {
        this.log.warn(`Zalo không nhận sticker mã ${tep.zaloStickerId}: ${(e as Error).message}; thử gửi GIF`);
      }
    }
    if (tep.type === 'image/gif') {
      if (tep.data.length > 5 * 1024 * 1024) throw new BadRequestException('Ảnh động gửi sang Zalo tối đa 5 MB');
      const meta = await sharp(tep.data, { animated: true, limitInputPixels: 40_000_000 }).metadata();
      const kichThuoc = { width: Math.round(meta.width ?? 0), height: Math.round(meta.pageHeight ?? meta.height ?? 0) };
      // Lần 1 (2026-11-20) Zalo trả -200 cho cả v3 /cs lẫn v2.0 /oa/message khi tin có `text: ''`. Nghiên cứu lần 2 (SDK chính thức zalo-php-sdk,
      // @warriorteam/redai-zalo-sdk, chat-adapter-zalo-oa): v2.0 đã ngừng hỗ trợ từ 20/06/2023; các thư viện v3 bỏ hẳn `text` khi không có chữ,
      // width/height là số đúng kích thước GIF, và có thể dùng `url` (GIF tối đa 1 MB) thay cho attachment_id. Chưa ai xác nhận chạy thật.
      // Nên: tin GIF không kèm chữ, thử attachment_id rồi `url`; chữ của sale gửi thành tin riêng sau ảnh.
      const tin = (phanTu: Record<string, unknown>) => ({ recipient: { user_id: zaloUserId }, message: { attachment: {
        type: 'template', payload: { template_type: 'media', elements: [{ media_type: 'gif', ...phanTu, ...kichThuoc }] } } } });
      const cach: { ten: string; body: () => Promise<unknown> }[] = [
        { ten: 'attachment_id', body: async () => tin({ attachment_id: await this.taiLenZalo('gif', tep.data, tep.name, tep.type) }) },
      ];
      if (tep.linkGif && tep.data.length <= 1024 * 1024) cach.push({ ten: 'url', body: async () => tin({ url: `${this.goc()}/api/v1${tep.linkGif}` }) });
      // Thử thêm bản nhỏ (tối đa 240 px) phòng khi Zalo có giới hạn kích thước ảnh động không ghi trong tài liệu.
      if (kichThuoc.width > 240 || kichThuoc.height > 240) cach.push({ ten: 'gif nhỏ 240px', body: async () => {
        const nho = await sharp(tep.data, { animated: true, limitInputPixels: 40_000_000 })
          .resize({ width: 240, height: 240, fit: 'inside' }).gif({ effort: 7, loop: 0 }).toBuffer();
        const m = await sharp(nho, { animated: true }).metadata();
        return { recipient: { user_id: zaloUserId }, message: { attachment: { type: 'template', payload: { template_type: 'media', elements: [{
          media_type: 'gif', attachment_id: await this.taiLenZalo('gif', nho, tep.name, tep.type), width: m.width, height: m.pageHeight ?? m.height }] } } } };
      } });
      const loi: string[] = [];
      for (const c of cach) {
        try {
          await this.goiApi(`${OPENAPI}/v3.0/oa/message/cs`, { method: 'POST', body: await c.body() });
          this.log.log(`Zalo nhận ảnh động (cách ${c.ten}, ${kichThuoc.width}x${kichThuoc.height}, ${tep.data.length} byte)${loi.length ? `; cách trước bị từ chối: ${loi.join('; ')}` : ''}`);
          if (chu) await this.guiTin(zaloUserId, chu);
          return;
        } catch (e) {
          loi.push(`${c.ten}: ${(e as Error).message}`);
        }
      }
      // Zalo không nhận ảnh động: gửi khung hình đầu dạng PNG qua đường gửi ảnh thường (đã chạy thật), khách vẫn thấy sticker, chỉ không chuyển động.
      this.log.warn(`Zalo không nhận ảnh động, gửi ảnh tĩnh thay thế. ${loi.join('; ')}`);
      const png = await sharp(tep.data, { limitInputPixels: 40_000_000 })
        .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
      return this.guiTep(zaloUserId, { data: png, type: 'image/png', name: tep.name.replace(/\.gif$/i, '') + '.png', anh: true }, chu);
    }
    if (tep.anh) {
      // Zalo chỉ nhận JPG/PNG tối đa 1 MB: ảnh WebP hoặc lớn hơn thì nén thành JPEG cho riêng bản gửi Zalo (bản lưu trong trang giữ nguyên).
      let data = tep.data, type = tep.type, ten = tep.name;
      if (type === 'image/webp' || data.length > ANH_ZALO_TOI_DA) {
        const nen = await nenJpeg(data, ANH_ZALO_TOI_DA).catch(() => null);
        if (!nen) throw new BadRequestException('Ảnh quá lớn, nén rồi vẫn trên 1 MB nên Zalo không nhận. Bạn thử ảnh nhỏ hơn nhé');
        data = nen; type = 'image/jpeg'; ten = ten.replace(/\.[a-z0-9]+$/i, '') + '.jpg';
      }
      const ma = await this.taiLenZalo('image', data, ten, type);
      await this.goiApi(`${OPENAPI}/v3.0/oa/message/cs`, {
        method: 'POST',
        body: { recipient: { user_id: zaloUserId }, message: { ...(chu ? { text: chu } : {}), attachment: { type: 'template', payload: { template_type: 'media', elements: [{ media_type: 'image', attachment_id: ma }] } } } },
      });
      return;
    }
    if (tep.data.length > 5 * 1024 * 1024) throw new BadRequestException('Tệp gửi sang Zalo tối đa 5 MB');
    const ma = await this.taiLenZalo('file', tep.data, tep.name, tep.type);
    await this.goiApi(`${OPENAPI}/v3.0/oa/message/cs`, { method: 'POST', body: { recipient: { user_id: zaloUserId }, message: { attachment: { type: 'file', payload: { token: ma } } } } });
    if (chu) await this.guiTin(zaloUserId, chu);
  }

  /** Gửi thẻ "Chia sẻ thông tin" của Zalo (mẫu request_user_info): khách bấm thì Zalo gửi lại sự kiện user_submit_info kèm SĐT. */
  /** Trả về mã tin Zalo (nếu có) để webhook báo lại tin OA vừa gửi thì không ghi trùng. */
  async xinThongTin(zaloUserId: string): Promise<string | null> {
    const j = await this.goiApi(`${OPENAPI}/v3.0/oa/message/cs`, {
      method: 'POST',
      body: {
        recipient: { user_id: zaloUserId },
        message: { attachment: { type: 'template', payload: { template_type: 'request_user_info', elements: [{ title: THE_XIN_SDT.title, subtitle: THE_XIN_SDT.subtitle, image_url: `${this.goc()}/logo.png` }] } } },
      },
    });
    const ma = j?.data?.message_id ?? j?.data?.msg_id;
    return typeof ma === 'string' && ma ? ma : null;
  }

  /** Tình trạng kết nối cho trang Kênh kết nối (chỉ admin). Không trả giá trị token. */
  async trangThai() {
    const c = await this.doc();
    const rt = await this.prisma.channelSecret.findFirst({ where: { channel: 'ZALO', name: 'refreshToken' }, select: { updatedAt: true } });
    const ngay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const het = Number(c.accessTokenExpiresAt);
    return {
      coToken: !!c.accessToken && !!c.refreshToken,
      accessTokenHetLuc: Number.isFinite(het) && het > 0 ? new Date(het).toISOString() : null,
      // Refresh token Zalo sống khoảng 3 tháng và được cấp mới mỗi lần làm mới: tính từ lần lưu gần nhất.
      refreshTokenHetLuc: rt ? new Date(rt.updatedAt.getTime() + 90 * 86_400_000).toISOString() : null,
      loiToken: this.loiToken,
      guiLoiHomNay: this.guiLoi.ngay === ngay ? this.guiLoi.so : 0,
    };
  }

  /**
   * Danh sách bài viết đã đăng trên OA (2026-12-07, chỉ đọc). `GET /v2.0/article/getslice?offset&limit&type=normal|video` theo tài liệu Zalo;
   * mỗi bài có id, title, status (show/hide), total_view, total_share, create_date, update_date (ms), thumb, link_view. Chưa chạy với OA thật.
   */
  async layBaiViet(offset: number, limit: number, loai: 'normal' | 'video') {
    // Zalo chỉ cho tối đa 10 bài mỗi lần gọi (lỗi -201), nên một trang lớn hơn thì gọi nhiều lần liên tiếp.
    const ds: any[] = [];
    let total = 0;
    for (let lay = 0; lay < limit; lay += 10) {
      const n = Math.min(10, limit - lay);
      const data = new URLSearchParams({ offset: String(offset + lay), limit: String(n), type: loai });
      const j = await this.goiApi(`${OPENAPI}/v2.0/article/getslice?${data.toString()}`, { method: 'GET' });
      const moi: any[] = Array.isArray(j?.data?.medias) ? j.data.medias : [];
      total = Number(j?.data?.total) || 0;
      ds.push(...moi);
      if (moi.length < n) break;
    }
    return {
      total,
      items: ds.map((b) => ({
        id: String(b.id ?? ''),
        type: b.type === 'video' ? ('video' as const) : ('normal' as const),
        title: String(b.title ?? ''),
        hidden: b.status !== 'show',
        views: Number(b.total_view) || 0,
        shares: Number(b.total_share) || 0,
        // Tên trường lượt thích, bình luận chưa đối chiếu tài liệu Zalo (getslice có thể không trả): thiếu thì là null, giao diện hiện "–".
        likes: Number.isFinite(Number(b.total_like ?? b.total_likes)) && (b.total_like ?? b.total_likes) != null ? Number(b.total_like ?? b.total_likes) : null,
        comments: Number.isFinite(Number(b.total_comment ?? b.total_comments)) && (b.total_comment ?? b.total_comments) != null ? Number(b.total_comment ?? b.total_comments) : null,
        createdAt: Number(b.create_date) ? new Date(Number(b.create_date)).toISOString() : null,
        updatedAt: Number(b.update_date) ? new Date(Number(b.update_date)).toISOString() : null,
        thumb: typeof b.thumb === 'string' && b.thumb.startsWith('https://') ? b.thumb : null,
        link: typeof b.link_view === 'string' && b.link_view.startsWith('https://') ? b.link_view : null,
      })),
    };
  }

  /**
   * Nội dung một bài viết (xem ngay trong trang, 2026-12-07). Chỉ giữ các khối chữ, ảnh, video và đường dẫn https,
   * để giao diện không phải hiện dữ liệu lạ từ Zalo.
   */
  async layChiTietBai(id: string) {
    const j = await this.goiApi(`${OPENAPI}/v2.0/article/getdetail?${new URLSearchParams({ id }).toString()}`, { method: 'GET' });
    const d = j?.data ?? {};
    const https = (v: unknown) => (typeof v === 'string' && v.startsWith('https://') ? v : null);
    const khoi: any[] = Array.isArray(d.body) ? d.body : [];
    const body = khoi
      .map((k) => {
        if (k?.type === 'text' && typeof k.content === 'string') return { type: 'text' as const, content: htmlSangChu(k.content) };
        if (k?.type === 'image') {
          const url = https(k.url) ?? https(k.photo_url) ?? https(k.thumb);
          return url ? { type: 'image' as const, url, caption: typeof k.caption === 'string' ? k.caption : '' } : null;
        }
        if (k?.type === 'video') {
          const url = https(k.url) ?? https(k.video_url);
          return url ? { type: 'video' as const, url, thumb: https(k.thumb) } : null;
        }
        return null;
      })
      .filter((k): k is NonNullable<typeof k> => !!k);
    return {
      id: String(d.id ?? id),
      title: htmlSangChu(String(d.title ?? '')),
      author: String(d.author ?? ''),
      // Bài đăng trên web Zalo OA không có mô tả: Zalo tự lấy đoạn đầu nội dung cho thẻ, ở đây làm giống vậy (2026-12-16).
      description: htmlSangChu(String(d.description ?? '')) || moTaTuNoiDung(body.map((k) => (k.type === 'text' ? k.content : ''))),
      cover: https(d.cover?.photo_url),
      body,
    };
  }

  /**
   * Tạo bài viết thường trên OA (2026-12-09, soạn bài). `POST /v2.0/article/create`, cần quyền quản lý bài viết của ứng dụng Zalo.
   * Thân yêu cầu do `dungBaiViet` dựng, luôn ở trạng thái ẩn. Zalo xử lý không đồng bộ và trả `token` để hỏi tiến độ.
   * Đường dẫn và cấu trúc theo thư viện bên thứ ba, **chưa chạy với OA thật**.
   */
  async taoBai(body: Record<string, unknown>): Promise<{ token: string | null }> {
    const j = await this.goiApi(`${OPENAPI}/v2.0/article/create`, { method: 'POST', body });
    const token = j?.data?.token ?? j?.token;
    if (typeof token !== 'string' || !token) this.log.warn(`Tạo bài Zalo: không thấy token trong phản hồi, khoá: ${Object.keys(j?.data ?? j ?? {}).join(',')}`);
    return { token: typeof token === 'string' && token ? token : null };
  }

  /** Hỏi tiến độ tạo bài (`POST /v2.0/article/verify`). Có mã bài (`id`) nghĩa là Zalo đã tạo xong. Chưa chạy với OA thật. */
  async tienDoBai(token: string): Promise<{ xong: boolean; id: string | null }> {
    const j = await this.goiApi(`${OPENAPI}/v2.0/article/verify`, { method: 'POST', body: { token } });
    const id = j?.data?.id ?? j?.id;
    return { xong: !!id, id: id ? String(id) : null };
  }

  /**
   * Hiện hoặc ẩn một bài viết thường. Zalo không có lệnh riêng: đọc bài hiện có rồi gửi lại `update` với `status` mới
   * (cách làm của thư viện bên thứ ba, chưa chạy với OA thật). Bài video chưa hỗ trợ.
   */
  async doiTrangThaiBai(id: string, status: 'show' | 'hide'): Promise<void> {
    const j = await this.goiApi(`${OPENAPI}/v2.0/article/getdetail?${new URLSearchParams({ id }).toString()}`, { method: 'GET' });
    const d = j?.data;
    if (!d || typeof d !== 'object') throw new BadRequestException('Không đọc được bài viết trên Zalo');
    if (d.type === 'video') throw new BadRequestException('Chưa hỗ trợ đổi trạng thái bài video');
    await this.goiApi(`${OPENAPI}/v2.0/article/update`, {
      method: 'POST',
      body: {
        id, type: 'normal', title: d.title, author: d.author, cover: d.cover, description: d.description, body: d.body,
        related_medias: d.related_medias ?? [], tracking_link: d.tracking_link, status, comment: d.comment ?? 'show',
      },
    });
  }

  /** Đọc bài gốc trên Zalo (`getdetail`, phần `data`) để sửa. */
  async layBaiGoc(id: string): Promise<any> {
    const j = await this.goiApi(`${OPENAPI}/v2.0/article/getdetail?${new URLSearchParams({ id }).toString()}`, { method: 'GET' });
    const d = j?.data;
    if (!d || typeof d !== 'object') throw new BadRequestException('Không đọc được bài viết trên Zalo');
    return d;
  }

  /** Sửa bài viết thường: `POST /v2.0/article/update` với toàn bộ nội dung mới (theo thư viện bên thứ ba, chưa chạy với OA thật). */
  async suaBai(body: Record<string, unknown>): Promise<void> {
    await this.goiApi(`${OPENAPI}/v2.0/article/update`, { method: 'POST', body });
  }

  /** Xoá hẳn một bài viết trên OA: `POST /v2.0/article/remove` với `{id}` (theo thư viện bên thứ ba, chưa chạy với OA thật). Không khôi phục được. */
  async xoaBai(id: string): Promise<void> {
    await this.goiApi(`${OPENAPI}/v2.0/article/remove`, { method: 'POST', body: { id } });
  }

  /**
   * Gửi tin chữ tư vấn cho khách. Zalo chỉ cho nhắn trong khung thời gian sau lần khách tương tác cuối.
   * `trichMa` (2026-12-08): msg_id của tin được trả lời, gửi kèm `quote_message_id` để khách thấy tin trích dẫn trên Zalo
   * (tên trường theo SDK bên thứ ba, chưa kiểm chứng). Zalo từ chối trích dẫn thì gửi lại tin thường để khách vẫn nhận được.
   * Trả về msg_id Zalo của tin vừa gửi (nếu có) để lần sau trả lời đúng tin này.
   */
  async guiTin(zaloUserId: string, text: string, trichMa?: string): Promise<string | null> {
    const gui = (message: Record<string, string>) => this.goiApi(`${OPENAPI}/v3.0/oa/message/cs`, { method: 'POST', body: { recipient: { user_id: zaloUserId }, message } });
    let j: any;
    if (trichMa) {
      try {
        j = await gui({ text, quote_message_id: trichMa });
      } catch (e) {
        this.log.warn(`Zalo không nhận tin trích dẫn, gửi tin thường: ${(e as Error).message}`);
        j = await gui({ text });
      }
    } else j = await gui({ text });
    const ma = j?.data?.message_id ?? j?.data?.msg_id;
    return typeof ma === 'string' && ma ? ma : null;
  }

  /** Tải ảnh lên Zalo một lần để dùng cho nhiều tin (gửi đồng loạt). Zalo nhận ảnh JPG/PNG tối đa 1 MB. */
  async taiAnhLen(data: Buffer, ten: string, mime: string): Promise<string> {
    return this.taiLenZalo('image', data, ten, mime);
  }

  /**
   * Tin truyền thông cá nhân (2026-11-30, gửi quảng cáo đồng loạt): Zalo chỉ cho gửi quảng cáo bằng loại tin này, trong hạn mức gói OA,
   * cho người đã quan tâm OA. Cấu trúc theo SDK bên thứ ba (template `promotion`: ảnh banner, tiêu đề, nội dung), chưa kiểm chứng khi chạy thật.
   */
  async guiTruyenThong(zaloUserId: string, tin: { tieuDe: string; noiDung: string; anhId?: string | null; nut?: { ten: string; link: string } }) {
    const elements: Record<string, unknown>[] = [];
    if (tin.anhId) elements.push({ type: 'banner', attachment_id: tin.anhId });
    elements.push({ type: 'header', content: tin.tieuDe });
    if (tin.noiDung) elements.push({ type: 'text', align: 'left', content: tin.noiDung });
    // Nút mở link (gửi bài viết, 2026-12-08): `buttons` loại `oa.open.url` theo SDK bên thứ ba, chưa kiểm chứng.
    const buttons = tin.nut ? [{ title: tin.nut.ten, image_icon: '', type: 'oa.open.url', payload: { url: tin.nut.link } }] : undefined;
    await this.goiApi(`${OPENAPI}/v3.0/oa/message/promotion`, {
      method: 'POST',
      body: { recipient: { user_id: zaloUserId }, message: { attachment: { type: 'template', payload: { template_type: 'promotion', language: 'VI', elements, ...(buttons ? { buttons } : {}) } } } },
    });
  }

  /**
   * OA thả biểu cảm vào một tin (2026-11-26). Theo diễn đàn Zalo for Developers: gửi `sender_action` qua API tin tư vấn,
   * `react_icon` là mã cảm xúc Zalo, `react_message_id` là msg_id của tin. Chưa kiểm chứng khi chạy thật.
   */
  async thaCamXuc(zaloUserId: string, msgId: string, maZalo: string) {
    await this.goiApi(`${OPENAPI}/v3.0/oa/message/cs`, { method: 'POST', body: { recipient: { user_id: zaloUserId }, sender_action: { react_icon: maZalo, react_message_id: msgId } } });
  }

  /** Tên và ảnh đại diện của khách; lỗi thì trả rỗng (không chặn việc nhận tin). Thử API v3.0 trước, rồi v2.0. */
  async hoSoKhach(zaloUserId: string): Promise<{ ten: string | null; anh: string | null }> {
    const data = encodeURIComponent(JSON.stringify({ user_id: zaloUserId }));
    for (const duong of [`/v3.0/oa/user/detail?data=${data}`, `/v2.0/oa/getprofile?data=${data}`]) {
      try {
        const j = await this.goiApi(`${OPENAPI}${duong}`, { method: 'GET' });
        const d = j?.data ?? {};
        const ten = typeof d.display_name === 'string' && d.display_name.trim() ? d.display_name.trim().slice(0, 120) : null;
        const anhNho = d.avatars && typeof d.avatars === 'object' ? (d.avatars['240'] ?? d.avatars['120']) : null;
        const anhRaw = typeof anhNho === 'string' ? anhNho : typeof d.avatar === 'string' ? d.avatar : null;
        const anh = anhRaw && /^https:\/\//.test(anhRaw) && anhRaw.length <= 1000 ? anhRaw : null;
        if (ten || anh) return { ten, anh };
      } catch (e) {
        this.log.warn(`Không lấy được hồ sơ khách Zalo qua ${duong.split('?')[0]}: ${(e as Error).message}`);
      }
    }
    return { ten: null, anh: null };
  }

  /**
   * Kéo lịch sử tin với một khách (mỗi lần tối đa 10 tin, lùi dần), cũ nhất trước. Lỗi thì ném ra để người dùng thấy lý do.
   * Có tuNgay: lùi tới khi gặp tin cũ hơn mốc (tối đa toiDa tin) rồi bỏ các tin cũ hơn mốc.
   */
  async layLichSu(zaloUserId: string, toiDa = 50, tuNgay?: Date): Promise<TinLichSu[]> {
    const tat: TinLichSu[] = [];
    for (let offset = 0; offset < toiDa; offset += 10) {
      const data = encodeURIComponent(JSON.stringify({ user_id: zaloUserId, offset, count: 10 }));
      const j = await this.goiApi(`${OPENAPI}/v2.0/oa/conversation?data=${data}`, { method: 'GET' });
      const mang = chuanHoaLichSu(j?.data, zaloUserId);
      // Chẩn đoán định dạng: chỉ ghi số lượng và tên trường (không ghi nội dung tin của khách).
      const dau = Array.isArray(j?.data) ? j.data[0] : undefined;
      this.log.log(`Lịch sử Zalo offset ${offset}: ${Array.isArray(j?.data) ? j.data.length : 'không phải mảng'} tin, đọc được ${mang.length}; trường tin đầu: ${dau && typeof dau === 'object' ? Object.keys(dau).join(',') : '-'}; khoá cấp ngoài: ${j && typeof j === 'object' ? Object.keys(j).join(',') : '-'}`);
      // Chẩn đoán tin ảnh/tệp: chỉ ghi loại và tên trường để biết link tệp nằm ở đâu.
      const khac = Array.isArray(j?.data) ? (j.data as Record<string, unknown>[]).find((x) => x && x.type && x.type !== 'text') : undefined;
      if (khac) this.log.log(`Lịch sử Zalo có tin loại ${String(khac.type)}; trường: ${Object.keys(khac).join(',')}; đọc được link: ${mang.some((t) => t.url) ? 'có' : 'không'}`);
      // Tin không có chữ (ảnh/tệp/trích dẫn có thể nằm ở đây): ghi loại, tên trường và cấu trúc trường lồng nhau (chỉ tên, không ghi nội dung).
      const rong = Array.isArray(j?.data) ? (j.data as Record<string, unknown>[]).filter((x) => x && typeof x === 'object' && !(typeof x.message === 'string' && x.message.trim())) : [];
      // Tin liên kết: ghi cấu trúc `links` (chỉ tên trường / kiểu, không ghi link) và có đọc ra link không.
      for (const x of (Array.isArray(j?.data) ? (j.data as Record<string, unknown>[]) : []).filter((x) => x && x.type === 'link').slice(0, 3)) {
        const l = x.links as unknown;
        const dau = Array.isArray(l) ? l[0] : l;
        const moTa = Array.isArray(l) ? `mảng ${l.length}, phần tử đầu ${dau && typeof dau === 'object' ? `{${Object.keys(dau).join('|')}}` : typeof dau}` : l && typeof l === 'object' ? `{${Object.keys(l).join('|')}}` : typeof l;
        const doc = mang.find((t) => t.msgId === (x.message_id ?? x.msg_id));
        this.log.log(`Lịch sử Zalo tin liên kết: links ${moTa}; đọc được link: ${doc && !doc.text.includes('xem trên Zalo OA') ? 'có' : 'không'}`);
      }
      for (const x of rong.slice(0, 3)) {
        const cauTruc = Object.entries(x).map(([k, v]) => (v && typeof v === 'object' ? `${k}{${Object.keys(v).join('|')}}` : `${k}:${typeof v}`)).join(',');
        this.log.log(`Lịch sử Zalo tin không chữ, loại ${String(x.type)}; ${cauTruc}`);
      }
      tat.push(...mang);
      if (!Array.isArray(j?.data) || j.data.length < 10) break;
      if (daQuaMoc(mang.map((t) => t.thoiGian), tuNgay)) break;
      if (tuNgay) await new Promise((r) => setTimeout(r, 150)); // lấy nhiều trang: nghỉ ngắn để không vượt giới hạn gọi của Zalo
    }
    const gap = new Map(tat.filter((t) => !tuNgay || t.thoiGian >= tuNgay).map((t) => [t.msgId, t]));
    return [...gap.values()].sort((a, b) => a.thoiGian.getTime() - b.thoiGian.getTime());
  }

  /** Các cuộc trò chuyện gần đây của OA (mỗi lần 10, lùi dần), mới nhất trước. Dùng để nhập khách đã nhắn từ trước khi nối. */
  async chatGanDay(toiDa = 200, tuNgay?: Date): Promise<ChatGanDay[]> {
    const c = await this.doc();
    const tat: ChatGanDay[] = [];
    for (let offset = 0; offset < toiDa; offset += 10) {
      const data = encodeURIComponent(JSON.stringify({ offset, count: 10 }));
      const j = await this.goiApi(`${OPENAPI}/v2.0/oa/listrecentchat?data=${data}`, { method: 'GET' });
      const dau = Array.isArray(j?.data) ? j.data[0] : undefined;
      this.log.log(`Chat gần đây Zalo offset ${offset}: ${Array.isArray(j?.data) ? j.data.length : 'không phải mảng'} mục; trường mục đầu: ${dau && typeof dau === 'object' ? Object.keys(dau).join(',') : '-'}; khoá cấp ngoài: ${j && typeof j === 'object' ? Object.keys(j).join(',') : '-'}`);
      if (!Array.isArray(j?.data) || !j.data.length) break;
      const trang = chuanHoaChatGanDay(j.data, c.oaId);
      tat.push(...trang);
      if (j.data.length < 10) break;
      if (daQuaMoc(trang.map((k) => k.gio), tuNgay)) break;
    }
    const gap = new Map<string, ChatGanDay>();
    for (const k of tat) if (!gap.has(k.userId) || gap.get(k.userId)!.gio < k.gio) gap.set(k.userId, k);
    return [...gap.values()].filter((k) => !tuNgay || k.gio >= tuNgay).sort((a, b) => b.gio.getTime() - a.gio.getTime());
  }
}
