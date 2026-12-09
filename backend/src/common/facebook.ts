import { createHmac, timingSafeEqual } from 'crypto';

/** Phiên bản Graph API. Gọi bản cũ đã hết hạn thì Meta tự nâng lên bản cũ nhất còn hỗ trợ, nên chỉ cần đổi khi muốn dùng tính năng mới. */
export const GRAPH = 'https://graph.facebook.com/v23.0';
/** Sự kiện webhook đăng ký cho Trang: tin khách, khách bấm nút, tin Trang gửi (để ghi tin nhân viên trả lời trên Meta Business Suite). */
export const SU_KIEN_WEBHOOK = 'messages,messaging_postbacks,message_echoes';
/** Messenger giới hạn 2.000 ký tự mỗi tin chữ. */
export const DO_DAI_TIN_TOI_DA = 2000;

/** So chữ ký `X-Hub-Signature-256: sha256=<hex>` = HMAC-SHA256(App Secret, nội dung gốc từng byte). */
export function chuKyFacebookHopLe(header: string | undefined, goc: Buffer | string, appSecret: string): boolean {
  if (!header || !appSecret) return false;
  const m = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!m) return false;
  const tinh = createHmac('sha256', appSecret).update(goc).digest();
  const nhan = Buffer.from(m[1], 'hex');
  return nhan.length === tinh.length && timingSafeEqual(nhan, tinh);
}

/** `appsecret_proof` gửi kèm mỗi lời gọi bằng Page token: Meta từ chối nếu App Secret không khớp, nên dùng được để kiểm tra khoá. */
export function appSecretProof(token: string, appSecret: string): string {
  return createHmac('sha256', appSecret).update(token).digest('hex');
}

/** So 2 chuỗi bí mật không lộ thời gian (mã xác minh webhook). */
export function bangNhau(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type DinhKemFb = { loai: string; url: string; ten: string | null };
export type SuKienFb =
  | { loai: 'khach'; psid: string; mid: string; text: string; tep: DinhKemFb[]; traLoiMid: string | null }
  | { loai: 'trang'; psid: string; mid: string; text: string; tep: DinhKemFb[]; appId: string | null };

const chu = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function docDinhKem(ds: unknown): DinhKemFb[] {
  if (!Array.isArray(ds)) return [];
  const ra: DinhKemFb[] = [];
  for (const d of ds as Record<string, unknown>[]) {
    const p = (d?.payload ?? {}) as Record<string, unknown>;
    const url = chu(p.url);
    if (!/^https:\/\//.test(url)) continue;
    // Sticker Messenger đến dạng ảnh có `sticker_id`.
    const loai = p.sticker_id ? 'sticker' : chu(d.type) || 'file';
    ra.push({ loai, url, ten: chu(p.title) || chu(d.title) || null });
  }
  return ra;
}

/**
 * Đọc sự kiện webhook Messenger (`object: "page"`, `entry[].messaging[]`). Bỏ qua đã xem, đã nhận, cảm xúc và loại chưa hỗ trợ.
 * Khách bấm nút (postback) được coi như khách gõ đúng chữ trên nút.
 */
export function phanTichFacebook(body: unknown): SuKienFb[] {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.object !== 'page' || !Array.isArray(b.entry)) return [];
  const ra: SuKienFb[] = [];
  for (const e of b.entry as Record<string, unknown>[]) {
    if (!Array.isArray(e?.messaging)) continue;
    for (const s of e.messaging as Record<string, unknown>[]) {
      const gui = chu((s.sender as Record<string, unknown> | undefined)?.id);
      const nhan = chu((s.recipient as Record<string, unknown> | undefined)?.id);
      const m = s.message as Record<string, unknown> | undefined;
      if (m && typeof m === 'object') {
        const mid = chu(m.mid);
        const text = chu(m.text);
        const tep = docDinhKem(m.attachments);
        if (!mid || (!text && !tep.length)) continue;
        if (m.is_echo === true) {
          if (nhan) ra.push({ loai: 'trang', psid: nhan, mid, text, tep, appId: m.app_id === undefined || m.app_id === null ? null : String(m.app_id) });
        } else if (gui) {
          const traLoi = chu((m.reply_to as Record<string, unknown> | undefined)?.mid);
          ra.push({ loai: 'khach', psid: gui, mid, text, tep, traLoiMid: traLoi || null });
        }
        continue;
      }
      const pb = s.postback as Record<string, unknown> | undefined;
      if (pb && typeof pb === 'object' && gui) {
        const text = chu(pb.title) || chu(pb.payload);
        const mid = chu(pb.mid) || `pb-${gui}-${String(s.timestamp ?? '')}`;
        if (text) ra.push({ loai: 'khach', psid: gui, mid, text, tep: [], traLoiMid: null });
      }
    }
  }
  return ra;
}

/** Meta chỉ cho đọc chi tiết 20 tin gần nhất của mỗi cuộc trò chuyện (tài liệu Conversations API); tin cũ hơn báo "đã bị xoá". */
export const SO_TIN_CU_TOI_DA = 20;

export type CuocTroChuyenFb = { id: string; psid: string; ten: string | null; gio: Date };
export type TinFbCu = { mid: string; tuKhach: boolean; text: string; tep: DinhKemFb[]; thoiGian: Date };

const ngay = (v: unknown): Date | null => {
  const d = typeof v === 'string' || typeof v === 'number' ? new Date(typeof v === 'number' && v < 1e12 ? v * 1000 : v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/** Danh sách cuộc trò chuyện của Trang (`GET /{page-id}/conversations?fields=participants,updated_time`): người không phải Trang là khách. */
export function docCuocTroChuyen(data: unknown, pageId: string): CuocTroChuyenFb[] {
  if (!Array.isArray(data)) return [];
  const ra: CuocTroChuyenFb[] = [];
  for (const c of data as Record<string, any>[]) {
    const id = chu(c?.id);
    const gio = ngay(c?.updated_time);
    const nguoi = (Array.isArray(c?.participants?.data) ? c.participants.data : []) as { id?: unknown; name?: unknown }[];
    const khach = nguoi.find((n) => n && String(n.id ?? '') && String(n.id) !== pageId);
    if (!id || !gio || !khach) continue;
    ra.push({ id, psid: String(khach.id), ten: chu(khach.name).slice(0, 120) || null, gio });
  }
  return ra;
}

/**
 * Khoảng ngày (giờ Việt Nam) admin chọn khi lấy hội thoại cũ, dạng `YYYY-MM-DD`. Trả mốc đầu ngày `tu` và cuối ngày `den`,
 * hoặc câu lỗi. Bỏ trống một đầu thì không giới hạn đầu đó.
 */
export function khoangNgayVN(tu?: string | null, den?: string | null): { tu: Date | null; den: Date | null } | string {
  const doc = (s: string, cuoi: boolean) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const d = new Date(`${s}T${cuoi ? '23:59:59.999' : '00:00:00.000'}+07:00`);
    // Ngày không có thật (31/02) thì Date tự lùi sang tháng sau: so lại theo giờ Việt Nam để bắt.
    return Number.isNaN(d.getTime()) || new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10) !== s ? null : d;
  };
  const a = tu ? doc(tu, false) : null;
  const b = den ? doc(den, true) : null;
  if ((tu && !a) || (den && !b)) return 'Ngày không hợp lệ';
  if (a && b && a > b) return '"Từ ngày" phải trước hoặc bằng "Đến ngày"';
  return { tu: a, den: b };
}

/**
 * Lọc một trang danh sách cuộc trò chuyện theo khoảng ngày. Meta xếp cuộc trò chuyện theo lần nhắn cuối, mới nhất trước,
 * nên gặp cuộc cũ hơn `tu` là dừng lật trang (`het`). Cuộc mới hơn `den` thì bỏ qua (đã thuộc đợt lấy sau).
 */
export function locTheoKhoang(ds: CuocTroChuyenFb[], tu: Date | null, den: Date | null): { giu: CuocTroChuyenFb[]; het: boolean } {
  const giu: CuocTroChuyenFb[] = [];
  for (const c of ds) {
    if (tu && c.gio < tu) return { giu, het: true };
    if (den && c.gio > den) continue;
    giu.push(c);
  }
  return { giu, het: false };
}

/**
 * Tin của một cuộc trò chuyện (`GET /{conversation-id}/messages?fields=id,created_time,from,message,attachments,sticker`), cũ nhất trước.
 * Người gửi khác Trang là khách. Tệp: ảnh (`image_data.url`), video (`video_data.url`), tệp khác (`file_url`), sticker (`sticker`).
 */
export function docTinCu(data: unknown, pageId: string): TinFbCu[] {
  if (!Array.isArray(data)) return [];
  const ra: TinFbCu[] = [];
  for (const m of data as Record<string, any>[]) {
    const mid = chu(m?.id);
    const thoiGian = ngay(m?.created_time);
    const tu = chu(m?.from?.id);
    if (!mid || !thoiGian || !tu) continue;
    const tep: DinhKemFb[] = [];
    if (/^https:\/\//.test(chu(m.sticker))) tep.push({ loai: 'sticker', url: chu(m.sticker), ten: null });
    for (const d of (Array.isArray(m?.attachments?.data) ? m.attachments.data : []) as Record<string, any>[]) {
      const anh = chu(d?.image_data?.url);
      const video = chu(d?.video_data?.url);
      const tepKhac = chu(d?.file_url);
      const [loai, url] = /^https:\/\//.test(anh) ? ['image', anh] : /^https:\/\//.test(video) ? ['video', video] : ['file', tepKhac];
      if (/^https:\/\//.test(url)) tep.push({ loai, url, ten: chu(d?.name) || null });
    }
    const text = chu(m.message);
    if (!text && !tep.length) continue;
    ra.push({ mid, tuKhach: tu !== pageId, text, tep, thoiGian });
  }
  return ra.sort((a, b) => a.thoiGian.getTime() - b.thoiGian.getTime());
}

/** Cắt tin dài thành các đoạn không quá `toiDa` ký tự, ưu tiên cắt ở xuống dòng rồi khoảng trắng. */
export function chiaDoan(text: string, toiDa = DO_DAI_TIN_TOI_DA): string[] {
  const ra: string[] = [];
  let con = text;
  while (con.length > toiDa) {
    const dau = con.slice(0, toiDa);
    let cat = dau.lastIndexOf('\n');
    if (cat < toiDa / 2) cat = dau.lastIndexOf(' ');
    if (cat < toiDa / 2) cat = toiDa;
    ra.push(con.slice(0, cat).trimEnd());
    con = con.slice(cat).trimStart();
  }
  if (con) ra.push(con);
  return ra;
}

/** Quyền token cần có: nhắn tin, và đăng ký Trang nhận sự kiện webhook. */
export const QUYEN_CAN = ['pages_messaging', 'pages_manage_metadata'];

/**
 * Đọc kết quả `debug_token` của Page access token. Trả câu lỗi tiếng Việt, hoặc null khi token dùng được.
 * Token Trang có `type: "PAGE"` và `profile_id` là ID Trang; quyền nằm ở `scopes` (và `granular_scopes[].target_ids`).
 */
export function loiToken(d: Record<string, unknown>, appId: string, pageId: string): string | null {
  if (d.is_valid !== true) return 'Page access token không hợp lệ hoặc đã hết hạn. Tạo lại token trong mục Cài đặt API Messenger rồi nhập lại.';
  if (d.app_id !== undefined && String(d.app_id) !== appId) return `Token này được tạo từ ứng dụng khác (App ID ${String(d.app_id)}), không phải ứng dụng có App ID đã nhập.`;
  if (d.type !== 'PAGE') return 'Đây không phải Page access token (có thể bạn đã dán token người dùng). Lấy token ở Cài đặt API Messenger → Tạo mã truy cập, dòng của Trang.';
  const gran = Array.isArray(d.granular_scopes) ? (d.granular_scopes as { scope?: string; target_ids?: unknown[] }[]) : [];
  const trangCuaToken = d.profile_id !== undefined ? String(d.profile_id) : null;
  const thuocTrang = trangCuaToken ? trangCuaToken === pageId : gran.some((g) => (g.target_ids ?? []).map(String).includes(pageId));
  if (!thuocTrang) return `Token này thuộc Trang khác${trangCuaToken ? ` (ID ${trangCuaToken})` : ''}, không khớp ID Trang đã nhập.`;
  const scopes = new Set([...(Array.isArray(d.scopes) ? (d.scopes as string[]) : []), ...gran.map((g) => g.scope ?? '')]);
  const thieu = QUYEN_CAN.filter((q) => !scopes.has(q));
  if (thieu.length) return `Token chưa có quyền ${thieu.join(', ')}. Tạo lại token ở Cài đặt API Messenger và bấm cho phép đủ các quyền được hỏi.`;
  return null;
}

/** Lỗi Graph API thành câu tiếng Việt cho admin/sale. Mã lỗi theo tài liệu Messenger Platform. */
export function loiGraph(j: unknown): string {
  const e = ((j ?? {}) as Record<string, unknown>).error as Record<string, unknown> | undefined;
  if (!e) return 'Facebook không trả lời đúng định dạng';
  const code = Number(e.code);
  const sub = Number(e.error_subcode);
  const msg = chu(e.message);
  if (code === 190) return 'Page access token không hợp lệ hoặc đã hết hạn. Tạo lại token trong mục Cài đặt API Messenger rồi nhập lại.';
  if (code === 100 && /appsecret_proof/i.test(msg)) return 'Khoá bí mật của ứng dụng (App Secret) không khớp với token. Kiểm tra lại App Secret trong Cài đặt ứng dụng → Cơ bản.';
  if (code === 10 && sub === 2018278) return 'Đã quá 24 giờ từ tin cuối của khách nên Messenger không cho gửi. Chờ khách nhắn lại, hoặc trả lời trên Meta Business Suite.';
  if (code === 551) return 'Người này hiện không nhận được tin nhắn từ Trang.';
  if (code === 100 && /permission|feature/i.test(msg)) return `Ứng dụng chưa có đủ quyền cho thao tác này (${msg.split('.')[0]}).`;
  if (code === 200 || code === 10) return `Ứng dụng chưa có đủ quyền: ${msg || 'không rõ'}`;
  if (code === 4 || code === 32 || code === 613) return 'Facebook đang giới hạn số lần gọi, thử lại sau ít phút.';
  return `Facebook báo lỗi ${Number.isFinite(code) ? code : ''}${sub ? `/${sub}` : ''}: ${msg || 'không rõ'}`;
}
