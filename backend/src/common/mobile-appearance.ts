import { boDau } from './text';
export type ScheduledTile = { enabled: boolean; start?: string; end?: string };
export function activeMobileTiles<T extends ScheduledTile>(tiles: T[], today: string): T[] {
  return tiles.filter(tile => tile.enabled && (!tile.start || tile.start <= today) && (!tile.end || tile.end >= today));
}

export const MOBILE_DEFAULT_CATEGORIES = [
  ['TOUR OF THE YEAR 2026', 'tour_of_the_year_2026', 'tour_year_2026.png'],
  ['TOUR CAO CẤP', 'tour_cao_cap', 'tour_cao_cap.png'],
  ['TOUR MICE', 'tour_mice', 'tour_mice.png'],
  ['TOUR MÙA THU - ĐÔNG', 'tour_mua_thu_dong', 'tour_mua_thu_dong.webp'],
  ['DU LỊCH XANH', 'tour_du_lich_xanh', 'tour_du_lich_xanh.png'],
  ['TOUR ĐỘC LẠ', 'tour_doc_la', 'tour_doc_la.webp'],
].map(([label, sourceMode, name]) => ({ label, sourceMode, categoryId: 0, image: 'builtin:' + name, enabled: true, tours: [] }));

export function editableMobileCategories<T>(config: { customCategories: boolean; categories: T[] }) {
  return config.customCategories ? config.categories : [...config.categories, ...MOBILE_DEFAULT_CATEGORIES];
}

export function validManualTourLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['benthanhtourist.com', 'www.benthanhtourist.com'].includes(url.hostname)
      && !url.username && !url.password && !url.port && /^\/tour\/[^/]+\/?$/.test(url.pathname);
  } catch { return false; }
}


/** URL của website không có tour_key trong API danh sách; so slug với tên đã bỏ dấu. */
export function mobileTourSlug(value: string): string {
  return boDau(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function matchMobileTourLink<T extends { name: string }>(rows: T[], link: string): T[] {
  if (!validManualTourLink(link)) return [];
  let slug: string;
  try { slug = mobileTourSlug(decodeURIComponent(new URL(link).pathname.split('/').filter(Boolean).pop()!)); }
  catch { return []; }
  const exact = rows.filter(row => mobileTourSlug(row.name) === slug);
  if (exact.length) return exact;
  const words = new Set(slug.split('-'));
  const score = (row: T) => {
    const tokens = new Set(mobileTourSlug(row.name).split('-'));
    const common = [...words].filter(word => tokens.has(word)).length;
    return common / Math.max(words.size, tokens.size);
  };
  return rows.map(row => ({ row, score: score(row) })).filter(item => item.score >= 0.65)
    .sort((a, b) => b.score - a.score).slice(0, 20).map(item => item.row);
}
