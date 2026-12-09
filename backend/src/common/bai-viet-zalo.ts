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
 * Chỉ nhận khối chữ và ảnh (ảnh phải là link https); chữ được đổi xuống dòng thành các đoạn riêng.
 * Trả `loi` (tiếng Việt, dùng thẳng cho giao diện) hoặc `body`. Cấu trúc theo thư viện bên thứ ba, chưa đối chiếu tài liệu chính thức của Zalo.
 */
export function dungBaiViet(v: BaiVao): { loi: string } | { body: Record<string, unknown> } {
  const title = (v.title ?? '').trim();
  const author = (v.author ?? '').trim();
  const description = (v.description ?? '').trim();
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
      const chu = String(k.content ?? '').trim();
      if (!chu) continue;
      if (chu.length > BAI_DO_DAI_KHOI_TOI_DA) return { loi: `Mỗi đoạn chữ tối đa ${BAI_DO_DAI_KHOI_TOI_DA} ký tự` };
      body.push({ type: 'text', content: chu });
    } else if (k?.type === 'image') {
      if (!laHttps(k.url)) return { loi: 'Ảnh trong bài phải là đường dẫn bắt đầu bằng https://' };
      body.push({ type: 'image', url: k.url });
    } else return { loi: 'Chỉ có khối chữ và ảnh' };
  }
  if (body.length === 0) return { loi: 'Thêm ít nhất một đoạn chữ hoặc một ảnh vào nội dung' };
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
