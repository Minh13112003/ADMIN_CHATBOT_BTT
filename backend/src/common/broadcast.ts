/**
 * Gửi quảng cáo đồng loạt (2026-11-30). Hàm thuần: khách nào gửi được, nội dung tách thế nào cho tin truyền thông Zalo.
 */
export const DO_DAI_TOI_DA = 1000;
export const SO_KHACH_TOI_DA = 500;
/** Facebook chỉ cho Trang gửi (kể cả nội dung quảng cáo) trong 24 giờ từ tin cuối của khách. */
export const KHUNG_FACEBOOK_MS = 24 * 3600_000;

export type KenhGui = 'WEB' | 'APP' | 'ZALO' | 'FACEBOOK';

/** null = gửi được; chuỗi = lý do không gửi được (hiện mờ trong danh sách chọn). */
export function lyDoKhongGui(kenh: KenhGui, tinKhachCuoi: Date | null, bayGio: Date): string | null {
  if (kenh === 'FACEBOOK') {
    if (!tinKhachCuoi || bayGio.getTime() - tinKhachCuoi.getTime() > KHUNG_FACEBOOK_MS) return 'Facebook chỉ cho gửi trong 24 giờ từ tin cuối của khách';
  }
  return null;
}

/** Kiểm tra nội dung trước khi gửi. Trả lỗi tiếng Việt hoặc null. */
export function loiNoiDung(text: string, coAnh: boolean, soKhach: number): string | null {
  const t = text.trim();
  if (!t && !coAnh) return 'Nhập nội dung quảng cáo hoặc chọn ảnh';
  if (!t) return 'Nhập nội dung quảng cáo (Zalo bắt buộc có chữ)';
  if (t.length > DO_DAI_TOI_DA) return `Nội dung tối đa ${DO_DAI_TOI_DA} ký tự`;
  if (soKhach < 1) return 'Chọn ít nhất 1 khách';
  if (soKhach > SO_KHACH_TOI_DA) return `Mỗi lần gửi tối đa ${SO_KHACH_TOI_DA} khách`;
  return null;
}

/**
 * Tin truyền thông Zalo có tiêu đề và đoạn nội dung riêng: dòng đầu làm tiêu đề (tối đa 100 ký tự), phần còn lại làm nội dung.
 * Chỉ một dòng ngắn thì chỉ có tiêu đề; dòng đầu quá dài thì cắt ở khoảng trắng gần nhất và đưa phần thừa xuống nội dung.
 */
export function tachTinTruyenThong(text: string): { tieuDe: string; noiDung: string } {
  const t = text.trim().replace(/\r\n/g, '\n');
  const xuongDong = t.indexOf('\n');
  let dau = xuongDong === -1 ? t : t.slice(0, xuongDong).trim();
  let sau = xuongDong === -1 ? '' : t.slice(xuongDong + 1).trim();
  if (dau.length > 100) {
    const cat = dau.lastIndexOf(' ', 99);
    const viTri = cat > 40 ? cat : 99;
    sau = `${dau.slice(viTri).trim()}${sau ? `\n${sau}` : ''}`;
    dau = `${dau.slice(0, viTri).trim()}…`;
  }
  return { tieuDe: dau, noiDung: sau };
}

/**
 * "Khách quan tâm" một lần gửi (chủ dự án hỏi 2026-11-30): khách nhắn lại trong vòng 3 ngày sau khi nhận quảng cáo.
 * Zalo / Facebook không báo khách đã đọc hay bấm vào tin, nên khách trả lời là dấu hiệu chắc chắn nhất.
 */
export const NGAY_QUAN_TAM = 3;

export function tiLeQuanTam(quanTam: number, daGui: number): number | null {
  return daGui > 0 ? Math.round((quanTam / daGui) * 100) : null;
}

/**
 * Gửi bài viết Zalo cho khách (2026-12-08, chủ dự án chốt giao diện): chọn nhiều bài, nhiều khách, lời chào có `{tên khách}`
 * đổi thành tên gọi của từng người (sale sửa được ở bước xem lại).
 */
export const TEN_KHACH = '{tên khách}';
export const SO_BAI_TOI_DA = 10;
export const LOI_CHAO_TOI_DA = 300;
export const TEN_GOI_TOI_DA = 60;

/** Lời chào cho một khách. Tên gọi trống thì dùng "bạn" để câu vẫn tự nhiên. */
export function chaoKhach(mau: string, tenGoi: string): string {
  const ten = tenGoi.replace(/\s+/g, ' ').trim() || 'bạn';
  return mau.split(TEN_KHACH).join(ten).trim();
}

/** Tin chữ (gửi kèm link, và là nội dung lưu trong hội thoại): lời chào, rồi mỗi bài một đoạn "tiêu đề + link". */
export function tinBaiViet(chao: string, bai: { title: string; link: string }[]): string {
  return [chao.trim(), ...bai.map((b) => `${b.title.trim()}\n${b.link}`)].filter(Boolean).join('\n\n');
}

/** Chỉ gửi link bài viết của Zalo (dạng `https://post.oa.zalo.me/d/...`), không gửi link lạ giao diện đưa lên. */
export function linkBaiHopLe(link: string): boolean {
  try {
    const u = new URL(link);
    return u.protocol === 'https:' && (u.hostname === 'zalo.me' || u.hostname.endsWith('.zalo.me'));
  } catch {
    return false;
  }
}

/** Cắt chữ cho vừa ô của tin truyền thông Zalo, thêm "…" khi bị cắt. */
export function catChu(chu: string, toiDa: number): string {
  const t = chu.replace(/\s+/g, ' ').trim();
  return t.length <= toiDa ? t : `${t.slice(0, toiDa - 1).trimEnd()}…`;
}
