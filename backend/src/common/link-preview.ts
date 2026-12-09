/**
 * Xem trước liên kết (thẻ như Zalo dưới tin có link), 2026-12-01. Hàm thuần có test.
 * Máy chủ tự tải trang của link nên phải chặn địa chỉ nội bộ (SSRF): chỉ https, cổng 443, IP công khai.
 */
import { isIP } from 'net';

export type TheLink = { url: string; site: string; title: string | null; description: string | null; image: string | null };

/** IP thuộc mạng nội bộ / máy chủ / dải đặc biệt: không được tải. */
export function ipNoiBo(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    if (s.startsWith('::ffff:')) return ipNoiBo(s.slice(7));
    return s === '::' || s === '::1' || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || s.startsWith('ff');
  }
  return true;
}

/** Link được phép xem trước: https, không có tài khoản/mật khẩu, cổng mặc định, tên miền (không phải IP nội bộ). Sai thì null. */
export function linkHopLe(raw: string): URL | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return null;
  if (isIP(host) && ipNoiBo(host)) return null;
  return u;
}

const TEN_KY_TU: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const maSo = (n: number) => (Number.isInteger(n) && n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : null);

/** Giải mã ký tự HTML một lượt (`&#x1b0;` hex như Facebook dùng, `&#432;` thập phân, tên thường gặp), để `&amp;#x1b0;` không bị giải mã 2 lần. */
export const giaiMa = (s: string) => s
  .replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (goc, hex?: string, so?: string, ten?: string) =>
    (hex ? maSo(parseInt(hex, 16)) : so ? maSo(Number(so)) : TEN_KY_TU[ten!.toLowerCase()]) ?? goc)
  .replace(/\s+/g, ' ').trim();

/** Đọc og:title / og:description / og:image (thiếu thì <title>, meta description). Ảnh tương đối đổi thành tuyệt đối, chỉ nhận https. */
export function docTheMeta(html: string, url: string): TheLink {
  const dau = html.slice(0, 300_000);
  const meta = (ten: string) => {
    for (const m of dau.matchAll(/<meta\b[^>]*>/gi)) {
      const the = m[0];
      const k = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(the)?.[1]?.toLowerCase();
      if (k !== ten) continue;
      const v = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(the);
      const giaTri = v ? giaiMa(v[1] ?? v[2] ?? '') : '';
      if (giaTri) return giaTri;
    }
    return null;
  };
  const tieuDeTrang = /<title[^>]*>([^<]*)<\/title>/i.exec(dau)?.[1];
  const title = meta('og:title') ?? meta('twitter:title') ?? (tieuDeTrang ? giaiMa(tieuDeTrang) || null : null);
  const description = meta('og:description') ?? meta('description') ?? meta('twitter:description');
  let image: string | null = null;
  const anh = meta('og:image') ?? meta('og:image:url') ?? meta('twitter:image');
  if (anh) {
    try {
      const u = new URL(anh, url);
      if (u.protocol === 'https:') image = u.toString();
    } catch { /* bỏ ảnh hỏng */ }
  }
  const site = meta('og:site_name') ?? new URL(url).hostname.replace(/^www\./, '');
  return { url, site: site.slice(0, 80), title: title?.slice(0, 200) ?? null, description: description?.slice(0, 300) ?? null, image };
}
