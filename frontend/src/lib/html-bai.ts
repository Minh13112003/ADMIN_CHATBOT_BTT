/**
 * HTML của khung soạn bài viết Zalo (2026-12-09). Chỉ giữ đoạn, xuống dòng, đậm, nghiêng, gạch chân, trích dẫn;
 * bỏ mọi thuộc tính. Backend làm sạch lại lần nữa (`common/bai-viet-zalo.ts`, `lamSachHtmlBai`), giữ 2 bên giống nhau.
 */
const THE_GIU = new Set(['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'blockquote']);

export const maHoa = (t: string) => t.replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function lamSachHtml(html: string): string {
  const s = html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  let ra = '';
  let i = 0;
  const the = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
  for (let m = the.exec(s); m; m = the.exec(s)) {
    ra += maHoa(s.slice(i, m.index));
    i = m.index + m[0].length;
    const ten = m[2]!.toLowerCase();
    if (!THE_GIU.has(ten)) continue;
    ra += ten === 'br' ? '<br>' : m[1] ? `</${ten}>` : `<${ten}>`;
  }
  return (ra + maHoa(s.slice(i))).trim();
}

/** Chữ thuần của một đoạn HTML (đếm ký tự, kiểm tra rỗng, tìm chỗ trống). */
export function chuCuaHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|blockquote|div)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Chữ thường (mẫu, đoạn hay dùng) thành các đoạn `<p>`, xuống dòng thành `<br>`. */
export function chuSangHtml(chu: string): string {
  return chu
    .split(/\n{2,}/)
    .map((d) => `<p>${maHoa(d).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export const MO_TA_TOI_DA = 300;

/**
 * Mô tả ngắn tự lấy khi sale để trống (chủ dự án chốt 2026-12-16, giống web Zalo OA): đoạn chữ đầu tiên của nội dung,
 * bỏ ảnh, lấy tới dòng trống đầu tiên (xuống dòng thường vẫn tính chung một đoạn). Quá 300 ký tự thì giữ 297 rồi thêm "...".
 * Phải tính ở đây vì `tachKhoi` bỏ dòng trống trước khi gửi backend.
 */
export function moTaTuDong(goc: HTMLElement): string {
  const dong: string[] = [];
  for (const n of Array.from(goc.childNodes)) {
    if (n.nodeType === Node.TEXT_NODE) dong.push(n.textContent ?? '');
    else if (n instanceof HTMLElement) {
      if (n.tagName === 'IMG') {
        dong.push('');
        continue;
      }
      const ban = n.cloneNode(true) as HTMLElement;
      ban.querySelectorAll('img').forEach((x) => x.remove());
      // Đoạn rỗng của khung soạn là <p><br></p>: bỏ một <br> cuối để thành dòng trống.
      dong.push(chuCuaHtml(ban.innerHTML.replace(/<br\s*\/?>\s*$/i, '')).replace(/\n+$/, ''));
    }
  }
  const doan = dong.join('\n').replace(/ /g, ' ').trim().split(/\n[ \t]*\n/)[0] ?? '';
  return catMoTa(doan.replace(/\s+/g, ' ').trim());
}

/** Cắt mô tả cho vừa 300 ký tự: giữ 297 ký tự đầu và thêm "...", không cắt đôi emoji. */
export function catMoTa(s: string): string {
  const chu = s.normalize('NFC');
  if (chu.length <= MO_TA_TOI_DA) return chu;
  return chu.slice(0, MO_TA_TOI_DA - 3).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + '...';
}

export type KhoiGui ={ type: 'text'; content: string } | { type: 'image'; url: string };

const DO_DAI_GOP = 4000;

/**
 * Đổi nội dung khung soạn thành các khối Zalo: các đoạn chữ liền nhau gộp thành một khối (Zalo giới hạn 30 khối),
 * mỗi ảnh là một khối riêng đúng vị trí. Ảnh chỉ nhận link https.
 */
export function tachKhoi(goc: HTMLElement): KhoiGui[] {
  const ra: KhoiGui[] = [];
  let cho = '';
  const day = () => {
    if (chuCuaHtml(cho).trim()) ra.push({ type: 'text', content: cho });
    cho = '';
  };
  const themDoan = (the: 'p' | 'blockquote', html: string) => {
    const sach = lamSachHtml(html);
    if (!chuCuaHtml(sach).trim()) return;
    cho += `<${the}>${sach}</${the}>`;
    if (cho.length > DO_DAI_GOP) day();
  };
  const themAnh = (img: HTMLImageElement) => {
    const url = img.getAttribute('src') ?? '';
    if (!url.startsWith('https://')) return;
    day();
    ra.push({ type: 'image', url });
  };
  for (const n of Array.from(goc.childNodes)) {
    if (n.nodeType === Node.TEXT_NODE) {
      themDoan('p', maHoa(n.textContent ?? ''));
      continue;
    }
    if (!(n instanceof HTMLElement)) continue;
    if (n.tagName === 'IMG') {
      themAnh(n as HTMLImageElement);
      continue;
    }
    const anh = Array.from(n.querySelectorAll('img'));
    const ban = n.cloneNode(true) as HTMLElement;
    ban.querySelectorAll('img').forEach((x) => x.remove());
    themDoan(n.tagName === 'BLOCKQUOTE' ? 'blockquote' : 'p', ban.innerHTML);
    anh.forEach(themAnh);
  }
  day();
  return ra;
}
