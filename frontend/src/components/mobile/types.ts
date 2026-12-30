import { linkTep } from '@/lib/api';

export type ManualTour = { tourKey?: string; image?: string; name: string; code: string; link: string; enabled: boolean };
export type Tile = { sourceMode?: string; tours?: ManualTour[]; label: string; categoryId: number; image: string; enabled: boolean; start?: string; end?: string };
export type Appearance = { logo: string; customCategories: boolean; categories: Tile[]; banners: Tile[] };
export type WebCategory = { id: number; name: string };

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

export const MAX_TOURS = 50;
export const MAX_CATEGORIES = 30;
export const MAX_BANNERS = 10;

/** Ảnh có sẵn của Mobile (builtin:), ảnh đã tải lên (/app/appearance/images/...) hoặc link https. */
export const imageUrl = (image: string) => (image.startsWith('builtin:') ? '/mobile-preview/' + image.slice(8) : image.startsWith('/') ? linkTep(image) : image);

export const vnd = (n: number | null | undefined) => (n ? n.toLocaleString('vi-VN') + ' đ' : 'Liên hệ');
export const ngayVN = (iso: string | null | undefined) => {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};
export const thoiLuong = (t: { days: number | null; nights: number | null }) => (t.days ? `${t.days} ngày${t.nights ? ` ${t.nights} đêm` : ''}` : '');

/** Link tour hợp lệ: https, đúng tên miền công ty, đường dẫn /tour/<slug>. Backend kiểm tra lại. */
export function linkTourHopLe(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && ['benthanhtourist.com', 'www.benthanhtourist.com'].includes(url.hostname) && /^\/tour\/[^/]+\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

/** Nguồn tour của danh mục để hiện cho admin. */
export function moTaNguon(tile: Tile, web?: WebCategory[]) {
  if (tile.categoryId > 0) return 'Website: ' + (web?.find((c) => c.id === tile.categoryId)?.name ?? `danh mục ${tile.categoryId}`);
  if (tile.sourceMode) return 'Danh mục gốc của app';
  return 'Chỉ tour tự thêm';
}

/** Lỗi khiến không xuất bản được (backend cũng chặn). Trả chuỗi rỗng khi ổn. */
export function loiTile(tile: Tile) {
  if (!tile.label.trim()) return 'Chưa có tên';
  if (tile.enabled && !tile.image) return 'Chưa có ảnh';
  if (tile.start && tile.end && tile.start > tile.end) return 'Ngày bắt đầu sau ngày kết thúc';
  return '';
}
