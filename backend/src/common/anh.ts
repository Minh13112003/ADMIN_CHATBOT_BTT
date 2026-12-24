import sharp from 'sharp';

/**
 * Cấu hình chung khi xử lý ảnh bằng sharp (2026-12-24), để backend không chạm trần 700 MB RAM của container:
 * - Tắt bộ nhớ đệm của sharp: mỗi ảnh chỉ xử lý một lần rồi lưu, giữ bản nháp trong RAM không có ích.
 * - Ảnh gốc tối đa 50 triệu điểm ảnh (ảnh điện thoại thường 12-50 triệu). Ảnh lưu vẫn thu về 1.600 px như cũ,
 *   giới hạn này chỉ từ chối ảnh siêu lớn chứ không làm giảm chất lượng.
 * - Mỗi lúc xử lý tối đa 2 ảnh, ảnh khác xếp hàng chờ.
 */
sharp.cache(false);

export const ANH_TOI_DA_DIEM_ANH = 50_000_000;
export const SO_ANH_CUNG_LUC = 2;

let dangChay = 0;
const hangCho: (() => void)[] = [];

/** Chạy `viec` khi còn chỗ (tối đa SO_ANH_CUNG_LUC việc cùng lúc), lỗi vẫn trả chỗ cho việc sau. */
export async function xepHangAnh<T>(viec: () => Promise<T>): Promise<T> {
  if (dangChay < SO_ANH_CUNG_LUC) dangChay++;
  else await new Promise<void>((xong) => hangCho.push(xong));
  try {
    return await viec();
  } finally {
    // Trao thẳng chỗ cho việc đang chờ để việc mới tới không chen ngang.
    const tiepTheo = hangCho.shift();
    if (tiepTheo) tiepTheo();
    else dangChay--;
  }
}
