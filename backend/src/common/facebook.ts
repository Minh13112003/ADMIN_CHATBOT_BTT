import { createHmac, timingSafeEqual } from 'crypto';

/** Phiên bản Graph API. Gọi bản cũ đã hết hạn thì Meta tự nâng lên bản cũ nhất còn hỗ trợ, nên chỉ cần đổi khi muốn dùng tính năng mới. */
export const CAI_DAT_ANH_KHACH_FB = 'layAnhKhach';
export const TAT_ANH_KHACH_FB = 'đã tắt lấy ảnh đại diện';

export function layAnhKhachFb(cauHinh: Record<string, string>): boolean {
  return cauHinh[CAI_DAT_ANH_KHACH_FB] !== 'false';
}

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

/** Tên tệp nằm trong link của Facebook (`.../123_n.pdf/VN-TOKYO.pdf?_nc_cat=...`), vì Meta thường không gửi tên riêng. Không có đuôi tệp thì null. */
export function tenTuLink(url: string): string | null {
  try {
    const ten = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '').replace(/["[\]]/g, '').trim();
    return /\.[a-z0-9]{2,5}$/i.test(ten) ? ten.slice(0, 200) : null;
  } catch {
    return null;
  }
}

function docDinhKem(ds: unknown): DinhKemFb[] {
  if (!Array.isArray(ds)) return [];
  const ra: DinhKemFb[] = [];
  for (const d of ds as Record<string, unknown>[]) {
    const p = (d?.payload ?? {}) as Record<string, unknown>;
    const url = chu(p.url);
    if (!/^https:\/\//.test(url)) continue;
    // Sticker Messenger đến dạng ảnh có `sticker_id`.
    const loai = p.sticker_id ? 'sticker' : chu(d.type) || 'file';
    ra.push({ loai, url, ten: chu(p.title) || chu(d.title) || (loai === 'file' ? tenTuLink(url) : null) });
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

/** Một dòng nhật ký khi lấy hội thoại cũ, hiện trong hộp "Lấy hội thoại cũ" như cửa sổ lệnh. */
export type DongNhatKyFb = { gio: string; muc: 'tt' | 'ok' | 'canh' | 'loi'; chu: string };
/** Số dòng nhật ký giữ lại (dòng cũ nhất bị bỏ), đủ xem mà giao diện hỏi tiến độ mỗi vài giây không nặng. */
export const SO_DONG_NHAT_KY = 300;

/** Thêm dòng vào nhật ký, giữ tối đa `toiDa` dòng mới nhất. Trả mảng mới (không sửa mảng cũ). */
export function themNhatKy(ds: DongNhatKyFb[], dong: Omit<DongNhatKyFb, 'gio'>, luc = new Date(), toiDa = SO_DONG_NHAT_KY): DongNhatKyFb[] {
  const ra = [...ds, { gio: luc.toISOString(), ...dong }];
  return ra.length > toiDa ? ra.slice(ra.length - toiDa) : ra;
}

/** Kết quả xử lý một khách, để viết thành một dòng nhật ký. `anh`: 'co' vừa lấy được, 'daCo' đã có từ trước, chuỗi khác là lý do không có ảnh. */
export type KetQuaKhachFb = { thuTu: number; tong: number; ten: string; moi: boolean; tinFacebook: number; tinThem: number; anh: 'co' | 'daCo' | string };

export function dongKhachFb(k: KetQuaKhachFb): Omit<DongNhatKyFb, 'gio'> {
  const tin = k.tinThem
    ? `thêm ${k.tinThem} tin (Facebook trả ${k.tinFacebook})`
    : k.tinFacebook ? `${k.tinFacebook} tin đều đã có, không thêm` : 'Facebook không trả tin nào';
  const boQuaAnh = k.anh === TAT_ANH_KHACH_FB;
  const anh = boQuaAnh ? k.anh : k.anh === 'co' ? 'có ảnh' : k.anh === 'daCo' ? 'ảnh đã có' : `không có ảnh: ${k.anh}`;
  return {
    muc: k.tinThem || k.moi ? 'ok' : !boQuaAnh && k.anh !== 'co' && k.anh !== 'daCo' ? 'canh' : 'tt',
    chu: `[${k.thuTu}/${k.tong}] ${k.ten} · ${k.moi ? 'khách mới' : 'khách đã có'} · ${tin} · ${anh}`,
  };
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
      if (/^https:\/\//.test(url)) tep.push({ loai, url, ten: chu(d?.name) || (loai === 'file' ? tenTuLink(url) : null) });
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
 * Đăng, sửa, xoá bài viết từ trang quản trị: chủ dự án hoãn 2026-12-28 để không đụng bài đang có trên Trang.
 * Mở lại: đổi thành true, đổi `DANG_BAI_BAT` ở frontend/src/pages/FacebookPage.tsx, thêm `pages_manage_posts` vào QUYEN_THEM và vào token.
 */
export const DANG_BAI_BAT: boolean = false;

/** Quyền của trang Trang Facebook (bài viết, bình luận, số liệu). Thiếu thì nhắn tin vẫn chạy, nên chỉ nhắc chứ không coi là kết nối hỏng. */
export const QUYEN_THEM: { quyen: string; viec: string }[] = [
  { quyen: 'pages_show_list', viec: 'chọn Trang' },
  { quyen: 'pages_read_engagement', viec: 'xem bài viết' },
  { quyen: 'pages_read_user_content', viec: 'xem bình luận' },
  { quyen: 'pages_manage_engagement', viec: 'trả lời, ẩn, xoá bình luận' },
  { quyen: 'read_insights', viec: 'xem số liệu Trang' },
];

function quyenCuaToken(d: Record<string, unknown>): Set<string> {
  const gran = Array.isArray(d.granular_scopes) ? (d.granular_scopes as { scope?: string }[]) : [];
  return new Set([...(Array.isArray(d.scopes) ? (d.scopes as string[]) : []), ...gran.map((g) => g.scope ?? '')]);
}

/** Câu nhắc các quyền thêm mà token chưa có, null khi đủ. */
export function thieuQuyenThem(d: Record<string, unknown>): string | null {
  const co = quyenCuaToken(d);
  const thieu = QUYEN_THEM.filter((q) => !co.has(q.quyen));
  if (!thieu.length) return null;
  return `Token chưa có quyền ${thieu.map((q) => `${q.quyen} (${q.viec})`).join(', ')}. Nhắn tin vẫn chạy; muốn dùng các phần này thì tạo lại token có thêm quyền.`;
}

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
  const scopes = quyenCuaToken(d);
  const thieu = QUYEN_CAN.filter((q) => !scopes.has(q));
  if (thieu.length) return `Token chưa có quyền ${thieu.join(', ')}. Tạo lại token ở Cài đặt API Messenger và bấm cho phép đủ các quyền được hỏi.`;
  return null;
}

/**
 * Mã lỗi Graph API báo hết hạn mức gọi: 4 (ứng dụng), 17 (người dùng), 32 (Trang), 613, 80001–80009 (giới hạn theo
 * Trang/doanh nghiệp, 80006 là Messenger). Gặp lỗi này thì phải ngừng gọi, gọi tiếp chỉ kéo dài thời gian bị khoá.
 */
export function laLoiGioiHan(j: unknown): boolean {
  const e = ((j ?? {}) as Record<string, unknown>).error as Record<string, unknown> | undefined;
  const code = Number(e?.code);
  return [4, 17, 32, 613].includes(code) || (code >= 80001 && code <= 80009);
}

/**
 * Mức đã dùng hạn mức gọi API (0–100) và số phút còn bị khoá, đọc từ header Meta gửi kèm mỗi phản hồi:
 * `X-App-Usage`, `X-Page-Usage` ({call_count, total_time, total_cputime}) và `X-Business-Use-Case-Usage`
 * ({"<id>": [{call_count, total_time, total_cputime, estimated_time_to_regain_access}]}). Lấy số cao nhất.
 */
export function mucDungApi(lay: (ten: string) => string | null): { phanTram: number; choPhut: number } | null {
  let phanTram = -1;
  let choPhut = 0;
  const doc = (o: unknown) => {
    if (!o || typeof o !== 'object') return;
    const x = o as Record<string, unknown>;
    for (const k of ['call_count', 'total_time', 'total_cputime']) if (typeof x[k] === 'number') phanTram = Math.max(phanTram, x[k] as number);
    if (typeof x.estimated_time_to_regain_access === 'number') choPhut = Math.max(choPhut, x.estimated_time_to_regain_access);
  };
  for (const ten of ['x-app-usage', 'x-page-usage', 'x-business-use-case-usage']) {
    const v = lay(ten);
    if (!v) continue;
    try {
      const j = JSON.parse(v) as unknown;
      if (ten === 'x-business-use-case-usage' && j && typeof j === 'object') {
        for (const ds of Object.values(j as Record<string, unknown>)) if (Array.isArray(ds)) ds.forEach(doc);
      } else doc(j);
    } catch {
      /* header hỏng thì bỏ qua */
    }
  }
  return phanTram < 0 && !choPhut ? null : { phanTram: Math.max(0, Math.min(100, phanTram)), choPhut };
}

/**
 * Nhịp nghỉ giữa 2 khách khi lấy hội thoại cũ, theo mức đã dùng hạn mức: chậm dần để chừa phần cho nhân viên nhắn khách,
 * từ `NGUONG_DUNG_API`% thì dừng hẳn ('dung').
 */
export const NGUONG_DUNG_API = 85;
export function nhipTheoMucDung(phanTram: number | null, coBanMs: number): number | 'dung' {
  if (phanTram === null || phanTram < 50) return coBanMs;
  if (phanTram < 70) return Math.max(coBanMs, 2000);
  if (phanTram < NGUONG_DUNG_API) return Math.max(coBanMs, 6000);
  return 'dung';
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
  if (laLoiGioiHan(j)) return 'Ứng dụng Facebook đã dùng hết hạn mức gọi API, Meta khoá tạm (thường dưới 1 giờ). Trong lúc này tin khách vẫn về, nhưng trả lời từ đây sẽ lỗi; trả lời gấp thì dùng Meta Business Suite.';
  return `Facebook báo lỗi ${Number.isFinite(code) ? code : ''}${sub ? `/${sub}` : ''}: ${msg || 'không rõ'}`;
}

/** ID bài viết / bình luận của Meta chỉ gồm số và dấu gạch dưới. Chặn chuỗi lạ trước khi ghép vào đường dẫn Graph API. */
export const laIdFacebook = (id: string) => /^\d+(_\d+)*$/.test(id) && id.length <= 100;

/** Giờ hẹn đăng bài: Meta chỉ nhận từ 10 phút đến 30 ngày sau. Trả giây UNIX, hoặc câu lỗi. */
export function gioHenDang(iso: string, now = new Date()): number | string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 'Giờ hẹn đăng không hợp lệ';
  const con = t - now.getTime();
  if (con < 10 * 60_000) return 'Giờ hẹn phải sau hiện tại ít nhất 10 phút';
  if (con > 30 * 24 * 3600_000) return 'Chỉ hẹn đăng được trong vòng 30 ngày';
  return Math.floor(t / 1000);
}

export type BaiFb = { id: string; noiDung: string; thoiGian: string | null; link: string | null; anh: string | null; soBinhLuan: number };
export type BinhLuanFb = {
  id: string; nguoi: string; cuaTrang: boolean; noiDung: string; thoiGian: string | null; anh: string | null;
  daAn: boolean; anDuoc: boolean; xoaDuoc: boolean; nhanRiengDuoc: boolean; traLoi: BinhLuanFb[];
};

/**
 * Chỉ số Page Insights còn dùng được theo tài liệu Meta đọc ngày 2026-12-28. Bộ `*_impressions`, `page_fans` cũ đã bị Meta bỏ.
 * `week` = 7 ngày, `days_28` = 28 ngày: Meta tự cộng (và tự loại người trùng), nên lấy giá trị cuối, không cộng từng ngày.
 */
export const CHI_SO_TRANG = {
  luotXem: 'page_media_view',
  nguoiXem: 'page_total_media_view_unique',
  tuongTac: 'page_post_engagements',
  ghePage: 'page_views_total',
  theoDoiMoi: 'page_daily_follows_unique',
  boTheoDoi: 'page_daily_unfollows_unique',
} as const;
/** Tổng người theo dõi chỉ có kỳ `day`, phải hỏi riêng. */
export const CHI_SO_THEO_DOI = 'page_follows';
export const CHI_SO_BAI = {
  luotXem: 'post_media_view',
  nguoiXem: 'post_total_media_view_unique',
  luotBam: 'post_clicks',
  camXuc: 'post_reactions_by_type_total',
} as const;
export type KySoLieu = 'week' | 'days_28';

/**
 * Giá trị mới nhất của từng chỉ số trong phản hồi insights (`data[].values[].value`). Giá trị dạng nhóm (cảm xúc theo loại) thì cộng lại.
 * Meta không trả chỉ số nào thì không có khoá đó: giao diện hiện "Chưa có", không hiện 0.
 */
export function docChiSo(data: unknown): Record<string, number> {
  const ra: Record<string, number> = {};
  if (!Array.isArray(data)) return ra;
  const so = (v: unknown): number | null => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (!v || typeof v !== 'object') return null;
    return Object.values(v).reduce<number>((t, x) => t + (typeof x === 'number' ? x : 0), 0);
  };
  for (const m of data as Record<string, any>[]) {
    const ten = chu(m?.name);
    const gia = Array.isArray(m?.values) ? m.values.map((v: any) => so(v?.value)).filter((v: number | null) => v !== null) : [];
    if (ten && gia.length) ra[ten] = gia[gia.length - 1];
  }
  return ra;
}

/** Đổi tên chỉ số của Meta sang khoá giao diện, thiếu thì null. */
export function ganChiSo<K extends string>(bang: Record<K, string>, so: Record<string, number>): Record<K, number | null> {
  return Object.fromEntries(Object.entries<string>(bang).map(([k, ten]) => [k, so[ten] ?? null])) as Record<K, number | null>;
}

const link = (v: unknown) => (/^https:\/\//.test(chu(v)) ? chu(v) : null);

export function docBaiViet(data: unknown): BaiFb[] {
  if (!Array.isArray(data)) return [];
  return (data as Record<string, any>[]).filter((p) => chu(p?.id)).map((p) => ({
    id: chu(p.id),
    noiDung: chu(p.message),
    thoiGian: ngay(p.scheduled_publish_time ?? p.created_time)?.toISOString() ?? null,
    link: link(p.permalink_url),
    anh: link(p.full_picture),
    soBinhLuan: Number(p.comments?.summary?.total_count ?? 0),
  }));
}

/** Bình luận của một bài, kèm một tầng trả lời. Meta có thể giấu người bình luận (`from`) khi ứng dụng chưa đủ quyền. */
export function docBinhLuan(data: unknown, pageId: string): BinhLuanFb[] {
  if (!Array.isArray(data)) return [];
  return (data as Record<string, any>[]).filter((c) => chu(c?.id)).map((c) => ({
    id: chu(c.id),
    nguoi: chu(c.from?.name) || 'Người dùng Facebook',
    cuaTrang: chu(c.from?.id) === pageId,
    noiDung: chu(c.message),
    thoiGian: ngay(c.created_time)?.toISOString() ?? null,
    anh: link(c.attachment?.media?.image?.src),
    daAn: c.is_hidden === true,
    anDuoc: c.can_hide === true || c.is_hidden === true,
    xoaDuoc: c.can_remove === true,
    nhanRiengDuoc: c.can_reply_privately === true,
    traLoi: docBinhLuan(c.comments?.data, pageId),
  }));
}
