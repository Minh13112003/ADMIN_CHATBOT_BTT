/** Khoá cài đặt chung (bảng app_settings). */
export const KHOA_TU_DONG_CHIA_LAI = 'autoAssign';

/**
 * Tự chia và tự chuyển người xử lý có đang bật không.
 * Ưu tiên giá trị admin đặt ở trang Cài đặt (database); chưa đặt thì theo `TU_DONG_CHIA_LAI` trong .env; không có thì bật.
 */
export function tuDongChiaLaiBat(giaTriDb: string | null | undefined, giaTriEnv: unknown): boolean {
  const tat = (v: unknown) => ['0', 'false', 'off'].includes(String(v).trim().toLowerCase());
  if (giaTriDb !== null && giaTriDb !== undefined && giaTriDb !== '') return !tat(giaTriDb);
  if (giaTriEnv === null || giaTriEnv === undefined || giaTriEnv === '') return true;
  return !tat(giaTriEnv);
}
