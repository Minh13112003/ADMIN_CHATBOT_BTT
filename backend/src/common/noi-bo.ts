/**
 * Chat nội bộ giữa nhân viên (chủ dự án chốt 2026-12-08). Hàm thuần, có test ở noi-bo.spec.ts.
 * - Chat 1-1: tìm đồng nghiệp bằng ĐÚNG Gmail rồi nhắn thẳng, không cần chấp nhận.
 * - Nhóm: tạo từ một chat 1-1, tối thiểu 3 người. Tên nhóm không bắt buộc, trống thì ghép tên (không kèm họ) các thành viên.
 * - Chủ nhóm: mọi quyền. Phó nhóm: thêm/xoá thành viên thường, đổi tên/ảnh; không giải tán, không chọn Phó, không chuyển chủ nhóm.
 * - Chỉ ghim tin nhắn, không ghim hội thoại.
 */
import { boDau } from './text';

export type VaiTroNhom = 'OWNER' | 'DEPUTY' | 'MEMBER';

export const SO_NGUOI_NHOM_TOI_THIEU = 3;
export const SO_NGUOI_NHOM_TOI_DA = 100;
export const DO_DAI_TIN_TOI_DA = 4000;
export const DO_DAI_TEN_NHOM_TOI_DA = 60;
/** Mã nhắc cả nhóm trong cột `mentions`. */
export const NHAC_TAT_CA = 'all';
export const CHU_NHAC_TAT_CA = '@Tất cả';

/** Khoá duy nhất của chat 1-1, không phụ thuộc ai mở trước. */
export function khoaChat1v1(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/** Tên gọi = chữ cuối của họ tên ("Nguyễn Nhật Minh" → "Minh"). */
export function tenGoi(hoTen: string): string {
  const w = hoTen.trim().split(/\s+/);
  return w[w.length - 1] || hoTen.trim();
}

/** Tên nhóm khi không đặt: tên gọi các thành viên theo thứ tự vào nhóm, cách nhau dấu phẩy. */
export function tenNhomMacDinh(hoTen: string[]): string {
  return hoTen.map(tenGoi).join(', ');
}

/** Gmail người dùng gõ: bỏ khoảng trắng, chữ thường. Chỉ nhận khi giống một địa chỉ email đầy đủ. */
export function chuanHoaEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export const quanLyDuoc = (vt: VaiTroNhom | null | undefined) => vt === 'OWNER' || vt === 'DEPUTY';

/** Ai xoá được ai khỏi nhóm: Chủ nhóm xoá mọi người trừ mình; Phó nhóm chỉ xoá thành viên thường. */
export function xoaThanhVienDuoc(nguoiLam: VaiTroNhom, nguoiBiXoa: VaiTroNhom): boolean {
  if (nguoiLam === 'OWNER') return nguoiBiXoa !== 'OWNER';
  if (nguoiLam === 'DEPUTY') return nguoiBiXoa === 'MEMBER';
  return false;
}

/** Chủ nhóm phải chuyển chủ nhóm trước khi rời. */
export function loiRoiNhom(vt: VaiTroNhom): string | null {
  return vt === 'OWNER' ? 'Chủ nhóm muốn rời thì chuyển chủ nhóm cho người khác trước' : null;
}

/** Kiểm tra số người khi tạo nhóm (đã gồm người tạo). */
export function loiSoNguoiNhom(soNguoi: number): string | null {
  if (soNguoi < SO_NGUOI_NHOM_TOI_THIEU) return `Nhóm cần ít nhất ${SO_NGUOI_NHOM_TOI_THIEU} người, bạn thêm ít nhất 1 người nữa nhé`;
  if (soNguoi > SO_NGUOI_NHOM_TOI_DA) return `Nhóm tối đa ${SO_NGUOI_NHOM_TOI_DA} người`;
  return null;
}

/** Tên nhóm người dùng đặt: trống thì null (dùng tên mặc định). */
export function chuanHoaTenNhom(raw: string | null | undefined): string | null {
  const t = (raw ?? '').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, DO_DAI_TEN_NHOM_TOI_DA) : null;
}

const thoat = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Ai được @ trong tin: "@Họ Tên" đúng họ tên thành viên (không phân biệt hoa thường, dấu), sau tên không còn chữ / số.
 * "@Tất cả" trả thêm `all`. Người gửi tự @ mình thì bỏ.
 */
export function timNhacTen(text: string, thanhVien: { id: string; fullName: string }[], nguoiGui?: string): string[] {
  const chu = boDau(text).toLowerCase();
  const ra: string[] = [];
  if (new RegExp(`${thoat(boDau(CHU_NHAC_TAT_CA).toLowerCase())}(?![\\p{L}\\p{N}])`, 'u').test(chu)) ra.push(NHAC_TAT_CA);
  for (const tv of thanhVien) {
    if (tv.id === nguoiGui) continue;
    const ten = boDau(tv.fullName.trim()).toLowerCase();
    if (ten && new RegExp(`@${thoat(ten)}(?![\\p{L}\\p{N}])`, 'u').test(chu)) ra.push(tv.id);
  }
  return ra;
}

/** Có báo (chuông, dòng thông báo) cho thành viên này không: không báo người gửi; tắt thông báo thì chỉ báo khi bị @ hoặc @Tất cả. */
export function canBao(tv: { userId: string; muted: boolean }, nguoiGui: string | null, nhac: string[]): boolean {
  if (tv.userId === nguoiGui) return false;
  if (!tv.muted) return true;
  return nhac.includes(NHAC_TAT_CA) || nhac.includes(tv.userId);
}

/** Sửa / thu hồi: chỉ người gửi, tin chưa thu hồi. */
export function loiSuaTinNoiBo(tin: { senderId: string | null; recalledAt: Date | null; attachmentPath?: string | null }, nguoiLam: string, suaChu: boolean): string | null {
  if (!tin.senderId || tin.senderId !== nguoiLam) return 'Chỉ người gửi mới sửa hoặc thu hồi được tin này';
  if (tin.recalledAt) return 'Tin đã thu hồi';
  if (suaChu && tin.attachmentPath) return 'Tin có file không sửa chữ được';
  return null;
}

/** Tìm hội thoại trong danh sách: theo tên hiển thị, tên thành viên (bỏ dấu), hoặc email thành viên. */
export function khopTimKiem(q: string, tenHienThi: string, thanhVien: { fullName: string; email: string }[]): boolean {
  const k = boDau(q.trim()).toLowerCase();
  if (!k) return true;
  if (boDau(tenHienThi).toLowerCase().includes(k)) return true;
  return thanhVien.some((t) => boDau(t.fullName).toLowerCase().includes(k) || t.email.toLowerCase().includes(k));
}
