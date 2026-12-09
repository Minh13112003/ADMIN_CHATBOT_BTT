/**
 * Mẫu bài viết Zalo (2026-12-09): bộ khung có sẵn, sale chỉ điền chỗ còn thiếu.
 * Chỗ trống viết dạng `{ten}`; giá trị lấy từ ô "Điền nhanh" và thay vào lúc xem trước và lúc tạo bài.
 * Chỗ nào chưa điền thì giữ nguyên `{ten}` và giao diện chặn tạo bài cho tới khi điền hoặc xoá.
 */

export type BienMau = { k: string; ten: string; vd: string; dai?: boolean };
export type KhoiMau = { type: 'text' | 'image'; value: string };
export type Mau = { id: string; ten: string; mo: string; tieuDe: string; moTa: string; khoi: KhoiMau[] };

export const BIEN_MAU: BienMau[] = [
  { k: 'tour', ten: 'Tên tour', vd: 'Đà Lạt 3N2Đ' },
  { k: 'diemDen', ten: 'Điểm đến', vd: 'Đà Lạt' },
  { k: 'soNgay', ten: 'Số ngày', vd: '3 ngày 2 đêm' },
  { k: 'gia', ten: 'Giá hiện tại', vd: '3.990.000đ' },
  { k: 'giaCu', ten: 'Giá cũ (khi giảm giá)', vd: '4.590.000đ' },
  { k: 'ngayDi', ten: 'Ngày khởi hành', vd: '20/12/2026' },
  { k: 'hanUuDai', ten: 'Hạn ưu đãi', vd: '31/12/2026' },
  { k: 'noiBat', ten: 'Điểm nổi bật (mỗi dòng một ý)', vd: '• Lịch trình gọn, không chạy vội', dai: true },
  { k: 'link', ten: 'Link đặt tour', vd: 'https://benthanhtourist.com/...' },
  { k: 'lienHe', ten: 'Liên hệ tư vấn', vd: 'Zalo hoặc 0900 000 000' },
];

const t = (value: string): KhoiMau => ({ type: 'text', value });
const a = (): KhoiMau => ({ type: 'image', value: '' });

export const MAU_BAI: Mau[] = [
  {
    id: 'gioi-thieu', ten: 'Giới thiệu tour', mo: 'Điểm nổi bật, giá, ngày đi',
    tieuDe: '{tour}: {soNgay} khám phá {diemDen}', moTa: 'Giá từ {gia} mỗi khách, khởi hành {ngayDi}.',
    khoi: [
      t('Bạn đang tìm một chuyến đi {soNgay} đến {diemDen}? {tour} đã sẵn sàng đón bạn.'),
      a(),
      t('Điểm nổi bật\n{noiBat}'),
      t('Giá từ {gia} mỗi khách\nKhởi hành: {ngayDi}\nXem lịch trình và đặt tour: {link}'),
      t('Cần tư vấn? Nhắn Zalo hoặc gọi {lienHe}.'),
    ],
  },
  {
    id: 'khuyen-mai', ten: 'Khuyến mãi có hạn', mo: 'Giảm giá, có giá cũ và hạn chót',
    tieuDe: 'Ưu đãi {tour}: chỉ còn {gia}', moTa: 'Giá cũ {giaCu}, nay còn {gia}. Áp dụng đến {hanUuDai}.',
    khoi: [
      t('Ưu đãi dành cho khách đặt {tour} đến hết {hanUuDai}.'),
      a(),
      t('Giá cũ: {giaCu}\nGiá ưu đãi: {gia}\nKhởi hành: {ngayDi}'),
      t('Số chỗ có hạn, đặt sớm để giữ giá.\nĐặt tour: {link}\nTư vấn: {lienHe}'),
    ],
  },
  {
    id: 'lich-khoi-hanh', ten: 'Lịch khởi hành', mo: 'Báo các ngày khởi hành của một điểm đến',
    tieuDe: 'Lịch khởi hành {diemDen}: {ngayDi}', moTa: 'Các ngày khởi hành {tour}, giá từ {gia}.',
    khoi: [
      t('Lịch khởi hành {tour}'),
      t('{ngayDi}'),
      t('Giá từ {gia} mỗi khách. Xem chi tiết và đặt chỗ: {link}'),
      t('Tư vấn nhanh: {lienHe}'),
    ],
  },
  {
    id: 'tour-moi', ten: 'Tour mới ra mắt', mo: 'Thông báo tour mới, kèm điểm hấp dẫn',
    tieuDe: 'Tour mới: {tour}', moTa: '{diemDen} {soNgay}, giá từ {gia}.',
    khoi: [
      t('Chúng tôi vừa có thêm {tour}. Đây là lý do bạn nên xem:'),
      t('{noiBat}'),
      a(),
      t('Khởi hành từ {ngayDi}, giá từ {gia}.\nChi tiết: {link}'),
      t('Liên hệ: {lienHe}'),
    ],
  },
  {
    id: 'cam-nang', ten: 'Cẩm nang điểm đến', mo: 'Mẹo đi một điểm đến, không bán hàng trực tiếp',
    tieuDe: 'Đi {diemDen} cần biết những gì', moTa: 'Gợi ý nhanh cho chuyến đi {diemDen}.',
    khoi: [
      t('Sắp đến {diemDen}? Đây là vài điều nên biết trước khi đi.'),
      t('{noiBat}'),
      a(),
      t('Muốn đi gọn, không lo sắp xếp? Xem {tour}: {link}'),
    ],
  },
  {
    id: 'thong-bao', ten: 'Thông báo chung', mo: 'Thông báo lịch nghỉ, thay đổi, nhắc khách',
    tieuDe: 'Thông báo từ Bến Thành Tourist', moTa: 'Thông tin cần biết dành cho quý khách.',
    khoi: [
      t('Kính gửi quý khách,'),
      t('Nội dung thông báo: (viết vào đây)'),
      t('Mọi thắc mắc xin liên hệ {lienHe}. Cảm ơn quý khách.'),
    ],
  },
];

/** Đoạn hay dùng, bấm để thêm vào cuối bài. */
export const DOAN_HAY_DUNG: { ten: string; value: string }[] = [
  { ten: 'Liên hệ tư vấn', value: 'Cần tư vấn? Nhắn Zalo hoặc gọi {lienHe}.' },
  { ten: 'Kêu gọi đặt tour', value: 'Số chỗ có hạn, đặt sớm để giữ giá.\nĐặt tour: {link}' },
  { ten: 'Hạn ưu đãi', value: 'Ưu đãi áp dụng đến hết {hanUuDai}.' },
  { ten: 'Giá và ngày đi', value: 'Giá từ {gia} mỗi khách.\nKhởi hành: {ngayDi}' },
  { ten: 'Giấy tờ khi đi', value: 'Lưu ý chung: vui lòng mang theo CCCD hoặc hộ chiếu còn hạn. Sửa lại theo từng tour.' },
];

const CHO_TRONG = /\{(\w+)\}/g;

/** Thay `{ten}` bằng giá trị đã điền; chỗ chưa điền giữ nguyên `{ten}`. */
export function thayBien(chu: string, v: Record<string, string>): string {
  return chu.replace(CHO_TRONG, (m, k: string) => (v[k]?.trim() ? v[k]!.trim() : m));
}

/** Các chỗ `{ten}` còn trống sau khi thay. */
export function choConTrong(chu: string, v: Record<string, string>): string[] {
  return thayBien(chu, v).match(CHO_TRONG) ?? [];
}

/** Tách chữ đã thay thành các đoạn thường và các chỗ trống, để tô nổi chỗ trống khi xem trước. */
export function tachCho(chu: string, v: Record<string, string>): { text: string; trong: boolean }[] {
  const da = thayBien(chu, v);
  const ra: { text: string; trong: boolean }[] = [];
  let cuoi = 0;
  for (const m of da.matchAll(CHO_TRONG)) {
    if (m.index! > cuoi) ra.push({ text: da.slice(cuoi, m.index), trong: false });
    ra.push({ text: m[0], trong: true });
    cuoi = m.index! + m[0].length;
  }
  if (cuoi < da.length) ra.push({ text: da.slice(cuoi), trong: false });
  return ra;
}
