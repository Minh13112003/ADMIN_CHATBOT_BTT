/**
 * Nội dung tab Tài khoản của app Mobile (2026-12-30): thông tin doanh nghiệp, văn phòng, điều khoản, chính sách bảo mật, hỏi đáp.
 * Lưu một khối JSON ở app_settings. Hàm ở đây chỉ giữ đúng trường đã khai báo, cắt khoảng trắng, bỏ dòng trống và báo lỗi tiếng Việt
 * kèm chỗ sai. Bản nháp được để trống; xuất bản thì các mục chính phải có đủ.
 * Đổi cấu trúc thì sửa theo: frontend/src/components/mobile/noi-dung.ts và app Mobile constants/mobileContent.ts.
 */
type Chu = { t: 'chu'; ten: string; max: number; trong?: boolean; kieu?: 'sdt' | 'email' | 'web' | 'ngay' };
type Co = { t: 'co' };
type Ds = { t: 'ds'; ten: string; max: number; muc: Luat; trong?: boolean };
type Nhom = { t: 'nhom'; ten?: string; o: Record<string, Luat> };
type Luat = Chu | Co | Ds | Nhom;

const chu = (ten: string, max = 300, them: Partial<Chu> = {}): Chu => ({ t: 'chu', ten, max, ...them });
const doan = (ten: string, max = 40, trong = false): Ds => ({ t: 'ds', ten, max, trong, muc: chu('Nội dung', 3000) });
const ds = (ten: string, max: number, o: Record<string, Luat>, trong = false): Ds => ({ t: 'ds', ten, max, trong, muc: { t: 'nhom', o } });
const nhom = (o: Record<string, Luat>, ten?: string): Nhom => ({ t: 'nhom', o, ten });
const co: Co = { t: 'co' };

const vanPhong = (ten: string) =>
  ds(ten, 40, { name: chu('Tên', 150), address: chu('Địa chỉ', 300), phones: ds('Số điện thoại', 6, { label: chu('Loại số', 30), number: chu('Số', 30, { kieu: 'sdt' }) }, true) }, true);
const tour = (ten: string) =>
  nhom({
    pay: doan('Thanh toán'), procedure: doan('Thủ tục chuyển / huỷ tour'), fees: doan('Phí chuyển / huỷ tour'), feeNote: chu('Ghi chú dưới bảng phí', 1000, { trong: true }),
    groups: ds('Lưu ý khi đăng ký tour', 15, { title: chu('Tiêu đề', 200), items: doan('Các dòng') }, true),
  }, ten);

const LUAT = nhom({
  company: nhom({
    name: chu('Tên doanh nghiệp', 200), brand: chu('Tên thương hiệu', 100), ceo: chu('Tổng Giám đốc', 100), taxCode: chu('Mã số thuế', 20),
    license: chu('Giấy phép kinh doanh', 400), travelLicense: chu('Giấy phép kinh doanh lữ hành quốc tế', 200), hq: chu('Trụ sở chính', 300),
    hotline: chu('Tổng đài', 30, { kieu: 'sdt' }), tel: chu('Điện thoại', 30, { kieu: 'sdt' }), email: chu('Email', 120, { kieu: 'email' }), website: chu('Website', 150, { kieu: 'web' }),
    intro: doan('Giới thiệu', 10),
    stats: ds('Số nổi bật', 3, { value: chu('Số', 12), label: chu('Chú thích', 30) }, true),
    businessLines: { t: 'ds', ten: 'Lĩnh vực hoạt động', max: 20, trong: true, muc: chu('Tên lĩnh vực', 80) },
    associations: ds('Hiệp hội', 15, { code: chu('Tên viết tắt', 15), name: chu('Tên đầy đủ', 150) }, true),
    serviceLines: ds('Đường dây theo dịch vụ', 15, { label: chu('Dịch vụ', 60), number: chu('Số', 30, { kieu: 'sdt' }) }, true),
  }, 'Thông tin doanh nghiệp'),
  officesVn: vanPhong('Văn phòng trong nước'),
  officesOverseas: vanPhong('Đại lý nước ngoài'),
  terms: nhom({
    updatedAt: chu('Ngày cập nhật', 10, { trong: true, kieu: 'ngay' }), showAi: co, aiNotice: chu('Ghi chú AI soạn', 500, { trong: true }),
    scope: nhom({ intro: chu('Lời mở đầu', 3000), bullets: doan('Các dòng') }, 'Phạm vi áp dụng'),
    account: doan('Tài khoản người dùng'),
    tour: nhom({ domestic: tour('Tour trong nước'), foreign: tour('Tour nước ngoài') }),
    voucher: nhom({
      yearly: chu('Voucher phát hành trong năm', 3000), tierIntro: chu('Voucher theo hạng', 3000), tierPending: co,
      tiers: ds('Bảng voucher theo hạng', 10, { tier: chu('Hạng', 30), code: chu('Mã', 40), percent: chu('Mức giảm', 10), perMonth: chu('Số lần mỗi tháng', 20) }, true),
      purchased: doan('Voucher đặt mua'), example: doan('Ví dụ', 20, true),
    }, 'Voucher'),
    responsibility: doan('Trách nhiệm của các bên'),
  }, 'Điều khoản'),
  privacy: nhom({ source: chu('Dòng ghi nguồn', 500, { trong: true }), sections: ds('Các mục', 30, { title: chu('Tiêu đề', 250), items: doan('Các dòng') }) }, 'Chính sách bảo mật'),
  faq: nhom({
    showAi: co, notice: chu('Ghi chú AI soạn', 500, { trong: true }),
    categories: ds('Nhóm câu hỏi', 15, { id: chu('Mã nhóm', 40), title: chu('Tên nhóm', 60), items: ds('Câu hỏi', 40, { q: chu('Câu hỏi', 300), a: doan('Trả lời', 15) }) }),
  }, 'Hỏi đáp'),
});

export type NoiDungMobile = Record<string, unknown>;
export class LoiNoiDung extends Error {}

const HOP_LE: Record<NonNullable<Chu['kieu']>, [RegExp, string]> = {
  sdt: [/^(?=(?:\D*\d){3})[\d\s+().-]+$/, 'số điện thoại chỉ gồm chữ số, dấu cách, dấu + ( ) . -'],
  email: [/^[^\s@<>"?&]+@[^\s@<>"?&]+\.[a-z]{2,}$/i, 'email chưa đúng'],
  web: [/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s<>"]*)?$/i, 'website chưa đúng, ví dụ benthanhtourist.com'],
  ngay: [/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'ngày chưa đúng'],
};

function doc(luat: Luat, v: unknown, xuatBan: boolean, noi: string[]): unknown {
  const loi = (m: string) => new LoiNoiDung(`${noi.filter(Boolean).join(' › ') || 'Nội dung'}: ${m}`);
  if (luat.t === 'co') return v === true;
  if (luat.t === 'chu') {
    if (v !== undefined && v !== null && typeof v !== 'string') throw loi('phải là chữ');
    let s = (v ?? '').replace(/\r\n?/g, '\n').trim();
    if (luat.kieu === 'web') s = s.replace(/^https?:\/\//i, '').replace(/\/$/, '');
    if (s.length > luat.max) throw loi(`dài quá ${luat.max} ký tự`);
    if (!s && xuatBan && !luat.trong) throw loi('chưa điền');
    // Bản nháp cho lưu dở; số, email, web sai chỉ chặn khi xuất bản vì app dùng để gọi, gửi thư, mở trang.
    if (s && luat.kieu && xuatBan && !HOP_LE[luat.kieu][0].test(s)) throw loi(HOP_LE[luat.kieu][1]);
    return s;
  }
  if (luat.t === 'ds') {
    if (v !== undefined && v !== null && !Array.isArray(v)) throw loi('phải là danh sách');
    const muc = (v ?? []) as unknown[];
    if (muc.length > luat.max) throw loi(`tối đa ${luat.max} mục`);
    const ra = muc
      .map((m, i) => ({ m, i }))
      // Dòng chữ để trống thì bỏ khi xuất bản, không bắt admin đi tìm để xoá.
      .filter(({ m }) => !(xuatBan && luat.muc.t === 'chu' && typeof m === 'string' && !m.trim()))
      .map(({ m, i }) => doc(luat.muc, m, xuatBan, [...noi, `mục ${i + 1}`]));
    if (!ra.length && xuatBan && !luat.trong) throw loi('cần ít nhất một mục');
    return ra;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw loi('thiếu dữ liệu');
  const nguon = v as Record<string, unknown>;
  return Object.fromEntries(Object.entries(luat.o).map(([k, l]) => [k, doc(l, nguon[k], xuatBan, [...noi, 'ten' in l && l.ten ? l.ten : ''])]));
}

export function docNoiDungMobile(v: unknown, xuatBan: boolean, homNay: string): NoiDungMobile {
  const ra = doc(LUAT, v, xuatBan, []) as { terms: { updatedAt: string }; faq: { categories: { id: string }[] } } & NoiDungMobile;
  const ma = ra.faq.categories.map((c) => c.id);
  if (new Set(ma).size !== ma.length) throw new LoiNoiDung('Hỏi đáp: có hai nhóm trùng mã, xoá một nhóm rồi tạo lại');
  if (xuatBan && !ra.terms.updatedAt) ra.terms.updatedAt = homNay;
  return ra;
}
