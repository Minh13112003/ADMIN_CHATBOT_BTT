/**
 * Nội dung bài viết Zalo trả về dạng HTML (`<p>...</p>`). Đổi sang chữ thường: thẻ đoạn và `<br>` thành xuống dòng,
 * bỏ mọi thẻ khác, giải mã ký tự `&amp;`..., gộp dòng trống thừa. Giao diện hiện bằng chữ thuần nên không chạy HTML lạ từ bên ngoài.
 */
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
