import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GIOI_HAN_PDF_FACEBOOK } from '../common/attachments';
import { CAI_DAT_ANH_KHACH_FB, GRAPH, SO_TIN_CU_TOI_DA, SU_KIEN_WEBHOOK, TAT_ANH_KHACH_FB, appSecretProof, chiaDoan, docCuocTroChuyen, docTinCu, laLoiGioiHan, layAnhKhachFb, locTheoKhoang, loiGraph, loiToken, mucDungApi, thieuQuyenThem, type CuocTroChuyenFb, type TinFbCu } from '../common/facebook';
import { giaiMa, maHoa } from '../common/secret-box';
import { PrismaService } from '../prisma/prisma.service';
import { AttachmentsService, type TepDaLuu } from '../storage/attachments.service';

/** Meta báo hết hạn mức gọi API: ai đang chạy hàng loạt (lấy hội thoại cũ) phải dừng ngay. */
export class GioiHanFbError extends BadRequestException {
  constructor(thongBao: string, readonly choPhut: number) {
    super(thongBao);
  }
}

/** Tên dòng trong `channel_secrets` ghi lần kiểm tra kết nối thành công gần nhất (không phải trường admin nhập). */
export const KET_NOI_LUC = 'ketNoiLuc';
type BuocKiemTra = { ten: string; ok: boolean; loi?: string };
export type KetQuaKiemTra = { ok: boolean; trang: { id: string; name: string } | null; buoc: BuocKiemTra[]; loi: string | null };

/**
 * Kết nối Facebook Messenger: gọi Graph API bằng Page access token (kèm `appsecret_proof`), gửi tin, đọc hồ sơ khách,
 * và tự kiểm tra + tự đăng ký webhook khi admin lưu thông tin. Tên API theo tài liệu Messenger Platform, chưa chạy với Trang thật.
 */
@Injectable()
export class FacebookService {
  private log = new Logger('Facebook');
  private guiLoi = { ngay: '', so: 0, lyDo: '' };
  /** Lý do lần đọc hồ sơ khách (tên, ảnh) gần nhất thất bại, để trang Kênh kết nối hiện ra thay vì phải xem log máy chủ. */
  private hoSoLoi: { luc: string; lyDo: string } | null = null;
  /**
   * Đếm số lần lấy được / không lấy được ảnh đại diện từ lúc máy chủ chạy, kèm lý do Facebook trả lần thiếu ảnh gần nhất
   * (2026-12-09: khách Facebook nhập về đều không có ảnh mà không có lỗi nào hiện ra, vì tên vẫn lấy được từ danh sách cuộc trò chuyện).
   */
  private anh = { coAnh: 0, khongAnh: 0, lyDo: null as string | null, luc: null as string | null };

  /** Mức đã dùng hạn mức gọi API theo header của phản hồi gần nhất (Meta khoá ứng dụng khi tới 100%). */
  mucDung: { phanTram: number; choPhut: number; luc: string } | null = null;
  /** Khách đã thử lấy ảnh mà Facebook không trả, từ lúc máy chủ chạy: lấy hội thoại cũ đợt sau không thử lại (tốn lượt gọi API). */
  private daThuAnh = new Set<string>();

  constructor(private prisma: PrismaService, private config: ConfigService, private tep: AttachmentsService) {}

  daThuAnhChua(psid: string) {
    return this.daThuAnh.has(psid);
  }

  goc() {
    return (this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3002').split(',')[0].trim().replace(/\/$/, '');
  }
  diaChiWebhook() { return `${this.goc()}/api/v1/webhooks/facebook`; }

  private khoa() {
    const k = this.config.get<string>('ENCRYPTION_KEY') ?? '';
    if (k.length < 32) throw new BadRequestException('Máy chủ chưa cấu hình ENCRYPTION_KEY');
    return k;
  }

  async doc(): Promise<Record<string, string>> {
    const k = this.config.get<string>('ENCRYPTION_KEY') ?? '';
    if (k.length < 32) return {};
    const dong = await this.prisma.channelSecret.findMany({ where: { channel: 'FACEBOOK' } });
    const ra: Record<string, string> = {};
    for (const d of dong) {
      const v = giaiMa(d.valueEnc, k);
      if (v !== null) ra[d.name] = v;
    }
    return ra;
  }

  /** Gọi Graph API bằng Page token. Lỗi thì ném BadRequest với câu tiếng Việt (xem `loiGraph`). */
  async goi(duong: string, tuy: { method?: 'GET' | 'POST' | 'DELETE'; json?: unknown; form?: FormData; query?: Record<string, string>; c?: Record<string, string> } = {}) {
    const c = tuy.c ?? (await this.doc());
    if (!c.pageAccessToken || !c.appSecret) throw new BadRequestException('Facebook chưa được kết nối (thiếu Page access token hoặc App Secret)');
    const q = new URLSearchParams({ ...(tuy.query ?? {}), access_token: c.pageAccessToken, appsecret_proof: appSecretProof(c.pageAccessToken, c.appSecret) });
    const r = await fetch(`${GRAPH}${duong}?${q}`, {
      method: tuy.method ?? 'GET',
      ...(tuy.json !== undefined ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(tuy.json) } : tuy.form ? { body: tuy.form } : {}),
      signal: AbortSignal.timeout(60_000),
    });
    const muc = mucDungApi((ten) => r.headers?.get?.(ten) ?? null);
    if (muc) this.mucDung = { ...muc, luc: new Date().toISOString() };
    const j = (await r.json().catch(() => ({}))) as Record<string, any>;
    if (!r.ok || j.error) {
      const loi = loiGraph(j);
      if (laLoiGioiHan(j)) {
        this.mucDung = { phanTram: 100, choPhut: Math.max(muc?.choPhut ?? 0, this.mucDung?.choPhut ?? 0), luc: new Date().toISOString() };
        this.log.error(`Facebook ${duong.split('?')[0]}: hết hạn mức gọi API`);
        throw new GioiHanFbError(loi, this.mucDung.choPhut);
      }
      if (duong.includes('/messages')) {
        const ngay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
        this.guiLoi = { ngay, so: (this.guiLoi.ngay === ngay ? this.guiLoi.so : 0) + 1, lyDo: loi };
      }
      this.log.error(`Facebook ${duong.split('?')[0]}: ${loi}`);
      throw new BadRequestException(loi);
    }
    return j;
  }

  /**
   * Kiểm tra kết nối sau khi admin lưu thông tin: (1) token đúng Trang và khớp App Secret, (2) đăng ký webhook của ứng dụng về máy chủ này
   * (Meta gọi thử ngay địa chỉ webhook với mã xác minh), (3) đăng ký Trang nhận sự kiện tin nhắn. Thành công thì ghi mốc để trang Kênh kết nối hiện "Đã kết nối".
   */
  async kiemTraKetNoi(): Promise<KetQuaKiemTra> {
    const c = await this.doc();
    const buoc: BuocKiemTra[] = [];
    const ketThuc = async (loi: string | null, trang: KetQuaKiemTra['trang'] = null): Promise<KetQuaKiemTra> => {
      if (loi) await this.prisma.channelSecret.deleteMany({ where: { channel: 'FACEBOOK', name: KET_NOI_LUC } });
      else {
        const valueEnc = maHoa(JSON.stringify({ luc: new Date().toISOString(), trang: trang?.name ?? '' }), this.khoa());
        await this.prisma.channelSecret.upsert({ where: { channel_name: { channel: 'FACEBOOK', name: KET_NOI_LUC } }, create: { channel: 'FACEBOOK', name: KET_NOI_LUC, valueEnc }, update: { valueEnc } });
      }
      this.log.log(loi ? `Kiểm tra kết nối thất bại: ${loi}` : `Kết nối thành công với Trang "${trang?.name}"`);
      return { ok: !loi, trang, buoc, loi };
    };
    const thieu = [['appId', 'App ID'], ['pageId', 'ID Trang'], ['appSecret', 'App Secret'], ['pageAccessToken', 'Page access token'], ['verifyToken', 'Mã xác minh webhook']].filter(([k]) => !c[k]).map(([, t]) => t);
    if (thieu.length) return ketThuc(`Còn thiếu: ${thieu.join(', ')}.`);

    // Kiểm tra token bằng debug_token (app token appId|appSecret): không cần quyền đọc Trang (pages_read_engagement),
    // đồng thời kiểm luôn App ID + App Secret, loại token, đúng Trang, và token đã có quyền nhắn tin chưa.
    let trang: { id: string; name: string };
    try {
      const q = new URLSearchParams({ input_token: c.pageAccessToken, access_token: `${c.appId}|${c.appSecret}` });
      const r = await fetch(`${GRAPH}/debug_token?${q}`, { signal: AbortSignal.timeout(30_000) });
      const j = (await r.json().catch(() => ({}))) as Record<string, any>;
      if (!r.ok || j.error) throw new BadRequestException(`App ID hoặc App Secret không đúng (${loiGraph(j)})`);
      const loi = loiToken(j.data ?? {}, c.appId, c.pageId);
      if (loi) throw new BadRequestException(loi);
      trang = { id: c.pageId, name: await this.tenTrang(c) };
      buoc.push({ ten: `Token đúng Trang "${trang.name}", khớp App ID và App Secret, có quyền nhắn tin`, ok: true });
      const thieuThem = thieuQuyenThem(j.data ?? {});
      buoc.push({ ten: 'Quyền xem bài viết, bình luận và số liệu Trang', ok: !thieuThem, ...(thieuThem ? { loi: thieuThem } : {}) });
    } catch (e) {
      buoc.push({ ten: 'Kiểm tra Page access token, App ID và App Secret', ok: false, loi: (e as Error).message });
      return ketThuc((e as Error).message);
    }

    const webhook = this.diaChiWebhook();
    try {
      if (!webhook.startsWith('https://')) throw new BadRequestException(`Địa chỉ webhook phải là https, hiện là ${webhook} (kiểm tra FRONTEND_URL trên máy chủ).`);
      const q = new URLSearchParams({ object: 'page', callback_url: webhook, verify_token: c.verifyToken, fields: SU_KIEN_WEBHOOK, access_token: `${c.appId}|${c.appSecret}` });
      const r = await fetch(`${GRAPH}/${encodeURIComponent(c.appId)}/subscriptions?${q}`, { method: 'POST', signal: AbortSignal.timeout(60_000) });
      const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (!r.ok || j.error) throw new BadRequestException(`${loiGraph(j)} (kiểm tra App ID, và địa chỉ webhook phải mở được từ Internet)`);
      buoc.push({ ten: 'Đăng ký webhook, Meta đã gọi thử máy chủ thành công', ok: true });
    } catch (e) {
      buoc.push({ ten: 'Đăng ký webhook về máy chủ này', ok: false, loi: (e as Error).message });
      return ketThuc((e as Error).message, trang);
    }

    try {
      await this.goi(`/${encodeURIComponent(c.pageId)}/subscribed_apps`, { method: 'POST', query: { subscribed_fields: SU_KIEN_WEBHOOK }, c });
      buoc.push({ ten: 'Trang đã đăng ký nhận tin nhắn qua ứng dụng', ok: true });
    } catch (e) {
      buoc.push({ ten: 'Đăng ký Trang nhận tin nhắn', ok: false, loi: (e as Error).message });
      return ketThuc((e as Error).message, trang);
    }
    return ketThuc(null, trang);
  }

  /** Tên Trang để hiện cho admin. Đọc tên có thể cần quyền đọc Trang mà ứng dụng chưa có: lỗi thì hiện ID, không coi là kết nối hỏng. */
  private async tenTrang(c: Record<string, string>): Promise<string> {
    try {
      const j = await this.goi(`/${encodeURIComponent(c.pageId)}`, { query: { fields: 'name' }, c });
      if (typeof j.name === 'string' && j.name.trim()) return j.name.trim();
    } catch {
      // bỏ qua
    }
    return `ID ${c.pageId}`;
  }

  async luuLayAnhKhach(layAnhKhach: boolean, userId: string) {
    const valueEnc = maHoa(String(layAnhKhach), this.khoa());
    const name = CAI_DAT_ANH_KHACH_FB;
    await this.prisma.channelSecret.upsert({
      where: { channel_name: { channel: 'FACEBOOK', name } },
      create: { channel: 'FACEBOOK', name, valueEnc, updatedById: userId },
      update: { valueEnc, updatedById: userId },
    });
    return { layAnhKhach };
  }

  async trangThai() {
    const c = await this.doc();
    let ketNoi: { luc: string; trang: string } | null = null;
    try {
      ketNoi = c[KET_NOI_LUC] ? JSON.parse(c[KET_NOI_LUC]) : null;
    } catch {
      ketNoi = null;
    }
    const ngay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    return { ketNoi, layAnhKhach: layAnhKhachFb(c), guiLoiHomNay: this.guiLoi.ngay === ngay ? this.guiLoi.so : 0, loiGuiGanNhat: this.guiLoi.ngay === ngay ? this.guiLoi.lyDo : null, loiHoSoGanNhat: this.hoSoLoi, anhDaiDien: this.anh, mucDungApi: this.mucDung };
  }

  /** Gửi tin chữ trả lời khách (trong khung 24 giờ). Tin dài hơn 2.000 ký tự được cắt thành nhiều tin. */
  async guiTin(psid: string, text: string) {
    for (const doan of chiaDoan(text)) {
      await this.goi('/me/messages', { method: 'POST', json: { recipient: { id: psid }, messaging_type: 'RESPONSE', message: { text: doan } } });
    }
  }

  /** Gửi ảnh hoặc tệp (multipart `filedata`); chữ kèm theo gửi thành tin riêng sau tệp. */
  async guiTep(psid: string, tep: { data: Buffer; type: string; name: string; anh: boolean }, chu: string) {
    const form = new FormData();
    form.append('recipient', JSON.stringify({ id: psid }));
    form.append('messaging_type', 'RESPONSE');
    form.append('message', JSON.stringify({ attachment: { type: tep.anh ? 'image' : 'file', payload: { is_reusable: false } } }));
    form.append('filedata', new Blob([new Uint8Array(tep.data)], { type: tep.type }), tep.name);
    await this.goi('/me/messages', { method: 'POST', form });
    if (chu) await this.guiTin(psid, chu);
  }

  /**
   * Tên và ảnh đại diện của khách. Cách 1: User Profile API (`/{psid}`), thử từ nhiều trường xuống ít trường vì Meta từ chối cả yêu cầu nếu một trường
   * không được phép. Cách 2 khi chưa có tên: danh sách cuộc trò chuyện của Trang (`/me/conversations?user_id=`), có tên người tham gia và chỉ cần
   * quyền đọc Trang, không cần quyền riêng để đọc hồ sơ người dùng. Cách 3 khi chưa có ảnh: `/{psid}/picture`. Lỗi thì trả rỗng, không chặn việc nhận tin.
   * `nhe` (lấy hội thoại cũ hàng loạt, tên đã có từ danh sách cuộc trò chuyện): chỉ 1 lần hỏi hồ sơ + 1 lần `/picture`, và hết hạn mức gọi API thì ném
   * `GioiHanFbError` để dừng cả đợt (2026-12-09: bản cũ gọi tới 6 lần mỗi khách, làm ứng dụng bị Meta khoá). Hết hạn mức thì luôn ngừng hỏi tiếp.
   */
  async hoSoKhach(psid: string, nhe = false, canTen = !nhe): Promise<{ ten: string | null; anh: string | null; lyDoAnh: string | null }> {
    const c = await this.doc();
    const layAnh = layAnhKhachFb(c);
    if (!layAnh && !canTen) return { ten: null, anh: null, lyDoAnh: TAT_ANH_KHACH_FB };

    let hetHanMuc = false;
    const batLoi = (e: unknown) => {
      if (e instanceof GioiHanFbError) {
        if (nhe) throw e;
        hetHanMuc = true;
      }
    };
    let ten: string | null = null;
    let anh: string | null = null;
    const loi: string[] = [];
    // Lý do không có ảnh, lấy từ lần hỏi có trường profile_pic (lỗi của các lần sau, như /picture, ít giá trị chẩn đoán hơn).
    let lyDoAnh: string | null = null;
    const truongHoSo = layAnh
      ? (nhe ? ['first_name,last_name,profile_pic'] : ['name,first_name,last_name,profile_pic', 'first_name,last_name,profile_pic', 'profile_pic', 'name'])
      : (nhe ? ['first_name,last_name'] : ['name,first_name,last_name', 'first_name,last_name', 'name']);
    for (const fields of truongHoSo) {
      if (hetHanMuc) break;
      try {
        const j = await this.goi(`/${encodeURIComponent(psid)}`, { c, query: { fields } });
        const t = (typeof j.name === 'string' && j.name.trim()) || [j.last_name, j.first_name].filter((x) => typeof x === 'string' && x.trim()).join(' ').trim();
        ten = t ? t.slice(0, 120) : null;
        anh = layAnh && typeof j.profile_pic === 'string' && /^https:\/\//.test(j.profile_pic) && j.profile_pic.length <= 1000 ? j.profile_pic : null;
        if (!anh && fields.includes('profile_pic')) lyDoAnh ??= j.profile_pic === undefined ? 'Facebook trả hồ sơ nhưng không có trường profile_pic' : 'Facebook trả link ảnh không dùng được';
        if (ten || anh) break;
      } catch (e) {
        batLoi(e);
        loi.push((e as Error).message);
        if (fields.includes('profile_pic')) lyDoAnh ??= (e as Error).message;
      }
    }
    if (!ten && !nhe && !hetHanMuc) {
      try {
        const j = await this.goi('/me/conversations', { c, query: { user_id: psid, fields: 'participants' } });
        const nguoi = (j.data?.[0]?.participants?.data ?? []) as { id?: string; name?: string }[];
        const t = nguoi.find((n) => String(n.id) === psid)?.name;
        if (typeof t === 'string' && t.trim()) ten = t.trim().slice(0, 120);
      } catch (e) {
        batLoi(e);
        loi.push((e as Error).message);
      }
    }
    if (layAnh && !anh && !hetHanMuc) {
      // Ảnh qua đường riêng /picture: có khi mở được dù hồ sơ bị từ chối. Ảnh mặc định (hình bóng người) bỏ qua để hộp thư hiện chữ cái đầu của tên.
      try {
        const j = await this.goi(`/${encodeURIComponent(psid)}/picture`, { c, query: { redirect: 'false', type: 'large' } });
        const u = j.data?.url;
        if (typeof u === 'string' && /^https:\/\//.test(u) && u.length <= 1000 && !j.data?.is_silhouette) anh = u;
        else if (j.data?.is_silhouette) lyDoAnh ??= 'Khách để ảnh mặc định hoặc ẩn ảnh đại diện';
      } catch (e) {
        batLoi(e);
        loi.push((e as Error).message);
      }
    }
    if (anh) this.anh.coAnh++;
    else if (layAnh && !hetHanMuc) {
      this.daThuAnh.add(psid);
      lyDoAnh ??= 'Facebook không trả ảnh cho người này';
      this.anh = { ...this.anh, khongAnh: this.anh.khongAnh + 1, lyDo: lyDoAnh, luc: new Date().toISOString() };
    }
    if (ten || anh) this.hoSoLoi = null;
    else {
      this.hoSoLoi = { luc: new Date().toISOString(), lyDo: loi.at(-1) || (layAnh ? 'Facebook không trả tên hay ảnh cho người này' : 'Facebook không trả tên cho người này') };
      this.log.warn(`Không lấy được hồ sơ khách Facebook: ${this.hoSoLoi.lyDo}`);
    }
    return { ten, anh, lyDoAnh: layAnh ? (anh ? null : lyDoAnh) : TAT_ANH_KHACH_FB };
  }

  /**
   * Mọi cuộc trò chuyện Messenger của Trang, mới nhất trước (`GET /{page-id}/conversations`, lật trang bằng con trỏ `after`).
   * Meta không có lọc theo ngày cho API này. Cần quyền `pages_messaging` và ứng dụng đã được duyệt để thấy khách không có vai trò trong ứng dụng.
   */
  async cuocTroChuyen(toiDa = 3000, khoang: { tu: Date | null; den: Date | null } = { tu: null, den: null }, dungChua: () => boolean = () => false, baoTrang?: (soTrang: number, soKhach: number) => void): Promise<CuocTroChuyenFb[]> {
    const c = await this.doc();
    if (!c.pageId) throw new BadRequestException('Facebook chưa được kết nối (thiếu ID Trang)');
    const tat: CuocTroChuyenFb[] = [];
    let after: string | undefined;
    // Giới hạn số trang lật (50 cuộc mỗi trang) để khoảng ngày quá xa không lật mãi.
    for (let soTrang = 0; tat.length < toiDa && soTrang < 400 && !dungChua(); soTrang++) {
      const j = await this.goi(`/${encodeURIComponent(c.pageId)}/conversations`, { query: { platform: 'messenger', fields: 'participants,updated_time', limit: '50', ...(after ? { after } : {}) }, c });
      const { giu, het } = locTheoKhoang(docCuocTroChuyen(j.data, c.pageId), khoang.tu, khoang.den);
      tat.push(...giu);
      baoTrang?.(soTrang + 1, tat.length);
      const tiep = typeof j.paging?.cursors?.after === 'string' ? j.paging.cursors.after : undefined;
      if (het || !j.paging?.next || !tiep || !Array.isArray(j.data) || !j.data.length) break;
      after = tiep;
      await new Promise((r) => setTimeout(r, 200));
    }
    return tat.slice(0, toiDa);
  }

  /** 20 tin gần nhất của một cuộc trò chuyện (giới hạn của Meta), cũ nhất trước. */
  async tinCu(conversationId: string): Promise<TinFbCu[]> {
    const c = await this.doc();
    const j = await this.goi(`/${encodeURIComponent(conversationId)}/messages`, { query: { fields: 'id,created_time,from,message,attachments,sticker', limit: String(SO_TIN_CU_TOI_DA) }, c });
    return docTinCu(j.data, c.pageId ?? '');
  }

  /** Tải ảnh/PDF khách gửi về máy chủ (link Facebook có hạn). Không được thì null để ghi dòng chữ thay thế. */
  async taiTep(url: string, ten?: string | null): Promise<TepDaLuu | null> {
    const batDau = Date.now();
    try {
      let buffer: Buffer;
      try {
        buffer = await this.taiVe(url, 45_000);
      } catch (e) {
        // Lỗi thoáng qua (mạng, CDN chưa sẵn tệp vừa gửi) thì thử lại một lần; đã chờ lâu hoặc tệp quá lớn thì thôi.
        if (e instanceof RangeError || Date.now() - batDau > 10_000) throw e;
        await new Promise((r) => setTimeout(r, 1000));
        buffer = await this.taiVe(url, 45_000);
      }
      return await this.tep.luu({ buffer, originalname: ten ?? undefined }, { choGif: true, pdfToiDa: GIOI_HAN_PDF_FACEBOOK });
    } catch (e) {
      // Không ghi link: link của Facebook mở được tệp của khách mà không cần đăng nhập.
      this.log.warn(`Không lưu được tệp từ Facebook (${ten ?? 'không tên'}, sau ${Math.round((Date.now() - batDau) / 1000)} giây): ${(e as Error).message}`);
      return null;
    }
  }

  /** Tải nội dung tệp. CDN có thể từ chối yêu cầu không giống trình duyệt nên gửi kèm User-Agent và Accept. */
  private async taiVe(url: string, hanMs: number): Promise<Buffer> {
    const r = await fetch(url, { signal: AbortSignal.timeout(hanMs), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BTTChatAdmin/1.0)', Accept: 'image/*,application/pdf,*/*;q=0.8' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const lon = Number(r.headers.get('content-length') ?? 0);
    if (lon > GIOI_HAN_PDF_FACEBOOK) throw new RangeError(`quá lớn (${Math.round(lon / 1024 / 1024)} MB)`);
    const buffer = Buffer.from(await r.arrayBuffer());
    if (buffer.length > GIOI_HAN_PDF_FACEBOOK) throw new RangeError('quá lớn');
    return buffer;
  }
}
