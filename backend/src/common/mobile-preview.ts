import { boDau } from './text';

/** Tour rút gọn cho khung xem trước Mobile trong trang quản trị (chỉ đọc). */
export type PreviewTour = {
  key: string;
  code: string;
  name: string;
  image: string;
  days: number | null;
  nights: number | null;
  price: number | null;
  departureDate: string | null;
  returnDate: string | null;
  departurePlace: string;
};

export type PreviewTourDetail = PreviewTour & {
  images: string[];
  featured: string[];
  departures: { code: string; departureDate: string; returnDate: string | null; price: number; seats: number | null }[];
  plans: { day: string; title: string; meals: string; content: string[] }[];
  included: string[];
  notIncluded: string[];
  terms: { title: string; content: string[] }[];
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
/** Chỉ nhận ảnh https để trình duyệt quản trị không tải nội dung lạ qua http hoặc javascript:. */
const https = (v: unknown) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(v) ? v : '');

const THUC_THE: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', bull: '•' };

/**
 * HTML của website thành các đoạn chữ thuần. Khung xem trước không chèn HTML lạ vào trang quản trị
 * (tránh XSS), nên bỏ thẻ, giữ xuống dòng theo khối, giải mã thực thể thường gặp.
 */
export function htmlSangDoan(html: unknown, max = 80): string[] {
  if (typeof html !== 'string' || !html.trim()) return [];
  const text = html
    .slice(0, 200_000)
    .replace(/<(script|style|iframe|noscript)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|div|li|ul|ol|h[1-6]|tr|table|section|blockquote)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, d: string) => { const c = Number(d); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => { const c = parseInt(h, 16); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
    .replace(/&([a-z]+);/gi, (m, n: string) => THUC_THE[n.toLowerCase()] ?? m);
  return text
    .split('\n')
    .map((d) => d.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter((d) => d && d !== '•')
    .slice(0, max)
    .map((d) => d.slice(0, 1500));
}

export function previewTour(r: Record<string, unknown>): PreviewTour {
  return {
    key: String(r.id ?? ''),
    code: str(r.code),
    name: str(r.name) || 'Tour',
    image: https(r.image),
    days: num(r.days),
    nights: num(r.nights),
    price: num(r.price),
    departureDate: str(r.departure_date) || null,
    returnDate: str(r.destination_date) || null,
    departurePlace: str(r.departure_place),
  };
}

export function previewTourDetail(d: Record<string, unknown>): PreviewTourDetail {
  const base = previewTour(d);
  const images = (Array.isArray(d.images) ? d.images : []).map(https).filter(Boolean).slice(0, 12);
  const rows = [d, ...(Array.isArray(d.tour_days) ? (d.tour_days as Record<string, unknown>[]) : [])];
  const departures = rows
    .filter((x) => typeof x.code === 'string' && typeof x.departure_date === 'string' && x.is_available !== false)
    .map((x) => ({ code: String(x.code), departureDate: String(x.departure_date), returnDate: str(x.destination_date) || null, price: num(x.price) ?? 0, seats: num(x.stock_qty) }))
    .filter((x, i, arr) => arr.findIndex((y) => y.code === x.code) === i)
    .sort((a, b) => a.departureDate.localeCompare(b.departureDate))
    .slice(0, 60);
  const plans = (Array.isArray(d.plans) ? (d.plans as Record<string, unknown>[]) : []).slice(0, 40).map((p) => ({
    day: str(p.day),
    title: htmlSangDoan(p.title, 1)[0] ?? '',
    meals: (Array.isArray(p.eats) ? p.eats : []).filter((x): x is string => typeof x === 'string').join(', '),
    content: htmlSangDoan(p.content, 40),
  }));
  const terms = ([
    ['Lưu ý', d.warning_note],
    ['Lưu ý visa', d.warning_note_visa],
    ['Điều kiện huỷ', d.cancel_booking],
    ['Hướng dẫn thanh toán', d.tuts_booking_payment],
    ['Phí huỷ tour', d.punishment_cancel_booking],
  ] as const).map(([title, html]) => ({ title, content: htmlSangDoan(html, 40) })).filter((t) => t.content.length);
  return {
    ...base,
    images: images.length ? images : base.image ? [base.image] : [],
    featured: htmlSangDoan(d.featured_description, 20),
    departures,
    plans,
    included: htmlSangDoan(d.tour_price_included, 40),
    notIncluded: htmlSangDoan(d.tour_price_not_included, 40),
    terms,
  };
}

/** Tên danh mục so không dấu, không phân biệt hoa thường, gộp khoảng trắng (giống resolveCategoryHashByName của Mobile). */
export function chuanTenDanhMuc(name: string): string {
  return boDau(name).toLowerCase().replace(/\s+/g, ' ').trim();
}
