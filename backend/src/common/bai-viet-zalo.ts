/**
 * Nội dung bài viết Zalo trả về dạng HTML (`<p>...</p>`). Đổi sang chữ thường: thẻ đoạn và `<br>` thành xuống dòng,
 * bỏ mọi thẻ khác, giải mã ký tự `&amp;`..., gộp dòng trống thừa. Giao diện hiện bằng chữ thuần nên không chạy HTML lạ từ bên ngoài.
 */
export const BAI_TIEU_DE_TOI_DA = 150;
export const BAI_TAC_GIA_TOI_DA = 50;
export const BAI_MO_TA_TOI_DA = 300;
export const BAI_SO_KHOI_TOI_DA = 30;
export const BAI_DO_DAI_KHOI_TOI_DA = 5000;
/** Link theo dõi mặc định của bài (Zalo bắt buộc có một đường dẫn https). */
export const BAI_LINK_MAC_DINH = 'https://benthanhtourist.com';

export type KhoiBaiVao = { type: string; content?: string; url?: string };
export type BaiVao = { title: string; author: string; description: string; coverUrl: string; blocks: KhoiBaiVao[]; trackingLink?: string };

const laHttps = (v: unknown): v is string => {
  if (typeof v !== 'string' || v.length > 1000) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !!u.hostname;
  } catch {
    return false;
  }
};

/**
 * Dựng thân yêu cầu "tạo bài viết thường" của Zalo (`POST /v2.0/article/create`) từ dữ liệu sale nhập (2026-12-09).
 * Luôn đặt `status: 'hide'`: bài tạo ra chưa hiện cho khách, người có quyền xem lại rồi mới bấm hiện.
 * Chỉ nhận khối chữ (HTML đã qua `lamSachHtmlBai`) và ảnh (link https).
 * Trả `loi` (tiếng Việt, dùng thẳng cho giao diện) hoặc `body`. Cấu trúc theo thư viện bên thứ ba, chưa đối chiếu tài liệu chính thức của Zalo.
 */
export function dungBaiViet(v: BaiVao): { loi: string } | { body: Record<string, unknown> } {
  const title = (v.title ?? '').trim();
  const author = (v.author ?? '').trim();
  let description = (v.description ?? '').trim();
  if (!title) return { loi: 'Nhập tiêu đề bài viết' };
  if (title.length > BAI_TIEU_DE_TOI_DA) return { loi: `Tiêu đề tối đa ${BAI_TIEU_DE_TOI_DA} ký tự` };
  if (!author) return { loi: 'Nhập tên tác giả' };
  if (author.length > BAI_TAC_GIA_TOI_DA) return { loi: `Tên tác giả tối đa ${BAI_TAC_GIA_TOI_DA} ký tự` };
  if (description.length > BAI_MO_TA_TOI_DA) return { loi: `Mô tả ngắn tối đa ${BAI_MO_TA_TOI_DA} ký tự` };
  if (!laHttps(v.coverUrl)) return { loi: 'Ảnh bìa phải là đường dẫn bắt đầu bằng https://' };
  if (!Array.isArray(v.blocks) || v.blocks.length === 0) return { loi: 'Thêm ít nhất một đoạn chữ hoặc một ảnh vào nội dung' };
  if (v.blocks.length > BAI_SO_KHOI_TOI_DA) return { loi: `Mỗi bài tối đa ${BAI_SO_KHOI_TOI_DA} khối nội dung` };
  const body: Record<string, unknown>[] = [];
  for (const k of v.blocks) {
    if (k?.type === 'text') {
      const chu = lamSachHtmlBai(String(k.content ?? ''));
      if (!htmlSangChu(chu)) continue;
      if (chu.length > BAI_DO_DAI_KHOI_TOI_DA) return { loi: `Mỗi đoạn chữ tối đa ${BAI_DO_DAI_KHOI_TOI_DA} ký tự` };
      body.push({ type: 'text', content: chu });
    } else if (k?.type === 'image') {
      if (!laHttps(k.url)) return { loi: 'Ảnh trong bài phải là đường dẫn bắt đầu bằng https://' };
      body.push({ type: 'image', url: k.url });
    } else return { loi: 'Chỉ có khối chữ và ảnh' };
  }
  if (body.length === 0) return { loi: 'Thêm ít nhất một đoạn chữ hoặc một ảnh vào nội dung' };
  // Zalo bắt buộc mô tả 1-300 ký tự (lỗi -201 thật trên VPS 2026-12-16). Giao diện đã tự lấy đoạn đầu nội dung
  // (`moTaTuDong` ở frontend); đây chỉ là dự phòng: đoạn chữ đầu bài, bài chỉ có ảnh thì lấy tiêu đề; quá 300 thì 297 + "...".
  if (!description) description = moTaTuNoiDung(body.map((k) => (k.type === 'text' ? htmlSangChu(String(k.content)) : ''))) || title;
  const link = laHttps(v.trackingLink) ? v.trackingLink : BAI_LINK_MAC_DINH;
  return {
    body: {
      type: 'normal',
      title,
      author,
      cover: { cover_type: 'photo', photo_url: v.coverUrl, status: 'show' },
      description,
      body,
      related_medias: [],
      tracking_link: link,
      status: 'hide',
      comment: 'show',
    },
  };
}

/**
 * Mô tả lấy từ nội dung (chủ dự án chốt 2026-12-16, giống web Zalo OA): đoạn chữ đầu tiên (tới dòng trống), bỏ ảnh;
 * quá 300 ký tự thì giữ 297 rồi thêm "...". `doanChu` là chữ thuần của từng khối, khối ảnh truyền chuỗi rỗng.
 */
export function moTaTuNoiDung(doanChu: string[]): string {
  const dau = doanChu.map((c) => c.trim().split(/\n[ \t]*\n/)[0]!.trim()).find(Boolean) ?? '';
  const gon = dau.replace(/\s+/g, ' ').normalize('NFC');
  return gon.length <= BAI_MO_TA_TOI_DA ? gon : gon.slice(0, BAI_MO_TA_TOI_DA - 3).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + '...';
}

export type BaiDeSua = {
  title: string;
  author: string;
  description: string;
  coverUrl: string;
  blocks: ({ type: 'text'; content: string } | { type: 'image'; url: string })[];
  /** Loại khối trong bài mà trang này chưa sửa được (video, thẻ sản phẩm...). Có thì không cho sửa ở đây. */
  khongHoTro: string[];
  /** Bài có định dạng ngoài đậm/nghiêng/gạch chân/trích dẫn (link, tiêu đề, màu chữ...): lưu lại sẽ mất định dạng đó. */
  matDinhDang: boolean;
};

const TEN_KHOI: Record<string, string> = { video: 'video', product: 'thẻ sản phẩm', form: 'biểu mẫu', gift: 'hộp quà' };

/**
 * Đổi chi tiết bài Zalo (`getdetail`, phần `data`) thành dữ liệu cho khung soạn khi bấm Sửa (2026-12-09).
 * Khối chữ làm sạch như khi tạo; ảnh chỉ nhận link https. Khối loại khác ghi vào `khongHoTro` để giao diện báo sửa trên Zalo OA.
 */
export function baiDeSua(d: any): BaiDeSua {
  const khoi: any[] = Array.isArray(d?.body) ? d.body : [];
  const blocks: BaiDeSua['blocks'] = [];
  const khongHoTro = new Set<string>();
  let matDinhDang = false;
  for (const k of khoi) {
    if (k?.type === 'text' && typeof k.content === 'string') {
      const sach = lamSachHtmlBai(k.content);
      if (!htmlSangChu(sach)) continue;
      if ([...k.content.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b/g)].some((m) => !THE_GIU.has(m[1]!.toLowerCase()) && m[1]!.toLowerCase() !== 'span')) matDinhDang = true;
      blocks.push({ type: 'text', content: sach });
    } else if (k?.type === 'image') {
      const url = [k.url, k.photo_url].find(laHttps);
      if (url) blocks.push({ type: 'image', url });
    } else khongHoTro.add(TEN_KHOI[k?.type] ?? `khối "${String(k?.type ?? 'lạ')}"`);
  }
  if (d?.type === 'video') khongHoTro.add('video');
  return {
    title: htmlSangChu(String(d?.title ?? '')),
    author: htmlSangChu(String(d?.author ?? '')),
    description: htmlSangChu(String(d?.description ?? '')),
    coverUrl: [d?.cover?.photo_url].find(laHttps) ?? '',
    blocks,
    khongHoTro: [...khongHoTro],
    matDinhDang,
  };
}

/**
 * Thân yêu cầu `POST /v2.0/article/update` khi sửa bài: nội dung mới do `dungBaiViet` dựng, nhưng giữ nguyên trạng thái
 * (đang hiện thì vẫn hiện), bình luận, link theo dõi và media liên quan của bài cũ. Chưa chạy với OA thật.
 */
export function ghepBaiSua(id: string, moi: Record<string, unknown>, cu: any): Record<string, unknown> {
  return {
    ...moi,
    id,
    status: cu?.status === 'show' ? 'show' : 'hide',
    comment: cu?.comment === 'hide' ? 'hide' : 'show',
    tracking_link: laHttps(cu?.tracking_link) ? cu.tracking_link : moi.tracking_link,
    related_medias: Array.isArray(cu?.related_medias) ? cu.related_medias : [],
  };
}

/** Thẻ được giữ trong khối chữ của bài: đoạn, xuống dòng, đậm, nghiêng, gạch chân, trích dẫn. */
const THE_GIU = new Set(['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'blockquote']);

/**
 * Làm sạch HTML của khối chữ trước khi gửi Zalo (2026-12-09, trình soạn có định dạng). Chỉ giữ các thẻ trong `THE_GIU`,
 * bỏ mọi thuộc tính (style, onclick, href...), bỏ hẳn `<script>`/`<style>` kèm nội dung, thẻ khác bỏ thẻ giữ chữ.
 * Dấu `<` `>` lẻ trong chữ được mã hoá. Zalo trả nội dung bài dạng `<p>`, nhưng việc Zalo hiện đúng các thẻ còn lại khi tạo bài **chưa kiểm chứng**.
 */
export function lamSachHtmlBai(html: string): string {
  const s = String(html ?? '').replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const maHoa = (t: string) => t.replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let ra = '';
  let i = 0;
  // Thẻ thật không có khoảng trắng sau "<" (trình duyệt cũng coi "a < b" là chữ).
  const the = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
  for (let m = the.exec(s); m; m = the.exec(s)) {
    ra += maHoa(s.slice(i, m.index));
    i = m.index + m[0].length;
    const ten = m[2]!.toLowerCase();
    if (!THE_GIU.has(ten)) continue;
    if (ten === 'br') ra += '<br>';
    else ra += m[1] ? `</${ten}>` : `<${ten}>`;
  }
  ra += maHoa(s.slice(i));
  return ra.trim();
}

/** Tên file ảnh bài viết lưu trên máy chủ: chỉ nhận đúng dạng do máy chủ tự đặt (uuid + .jpg), chặn đường dẫn lạ. */
export const TEN_ANH_BAI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;
export const duongDanAnhBai = (ten: string) => `bai-viet/${ten}`;
/** Zalo giới hạn ảnh bài viết 1 MB (theo thư viện bên thứ ba). */
export const ANH_BAI_TOI_DA_BYTE = 1024 * 1024;

export function htmlSangChu(html: string): string {
  const chu = html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|h[1-6]|li|tr)\s*>/gi, '\n\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&amp;/gi, '&');
  return chu
    .split('\n')
    .map((d) => d.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
