/**
 * Thông tin vé máy bay gửi riêng cho khách (chủ dự án yêu cầu 2026-12-31). Sale dán ảnh, file hoặc link, máy tự đọc (`doc-ve.ts`).
 * Hãng bay không có API công khai để tra vé bằng mã đặt chỗ, nên không tự tra và không tự tạo mã QR lên máy bay:
 * mã đó chỉ hãng cấp sau khi khách làm thủ tục. Sale đính kèm vé điện tử / thẻ lên máy bay thật nếu có.
 */

/** Tên hãng và trang chính thức. Hãng không có trong danh sách thì sale tự gõ tên, tin không kèm link. */
export const HANG_BAY: Record<string, string> = {
  'Vietnam Airlines': 'https://www.vietnamairlines.com',
  'Vietjet Air': 'https://www.vietjetair.com',
  'Bamboo Airways': 'https://www.bambooairways.com',
  'Sun PhuQuoc Airways': 'https://www.sunphuquocairways.com',
};

export type HanhKhachBay = { name: string; ticketNo?: string };
export type ChangBay = { flightNo: string; from: string; to: string; departDate: string; departTime: string; arriveDate?: string; arriveTime?: string };
export type VeMayBay = { airline: string; pnr: string; passengers: HanhKhachBay[]; flights: ChangBay[]; baggage?: string | null; note?: string | null };

/** Zalo và Messenger nhận tối đa 2.000 ký tự mỗi tin. */
export const VE_TOI_DA_KY_TU = 2000;
export const TIEU_DE_VE = 'THÔNG TIN VÉ MÁY BAY';

const gon = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const lienHoa = (s?: string | null) => (s ?? '').replace(/[\s-]/g, '').toUpperCase();

export function chuanHoaVe(v: VeMayBay): VeMayBay {
  return {
    airline: gon(v.airline),
    pnr: lienHoa(v.pnr),
    passengers: v.passengers.map((p) => ({ name: gon(p.name).toLocaleUpperCase('vi'), ...(lienHoa(p.ticketNo) ? { ticketNo: lienHoa(p.ticketNo) } : {}) })),
    flights: v.flights.map((f) => ({
      flightNo: lienHoa(f.flightNo),
      from: gon(f.from),
      to: gon(f.to),
      departDate: f.departDate,
      departTime: f.departTime,
      // Không nhập ngày hạ cánh thì hiểu là cùng ngày cất cánh.
      ...(f.arriveTime ? { arriveTime: f.arriveTime, arriveDate: f.arriveDate || f.departDate } : {}),
    })),
    baggage: gon(v.baggage) || null,
    note: (v.note ?? '').trim() || null,
  };
}

function ngayThat(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}
const gioThat = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const ngayVN = (iso: string) => iso.split('-').reverse().join('/');

/** Câu lỗi tiếng Việt, hoặc null. Nhận vé đã qua `chuanHoaVe`. */
export function loiVe(v: VeMayBay): string | null {
  if (!v.airline) return 'Nhập tên hãng bay';
  if (!/^[A-Z0-9]{5,10}$/.test(v.pnr)) return 'Mã đặt chỗ gồm 5 đến 10 chữ cái không dấu hoặc số, ví dụ ABC123';
  if (!v.flights.length) return 'Nhập ít nhất một chuyến bay';
  for (const [i, f] of v.flights.entries()) {
    const c = v.flights.length > 1 ? `Chuyến ${i + 1}: ` : '';
    if (!/^(?=.?[A-Z])[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(f.flightNo)) return `${c}số hiệu chuyến bay chưa đúng, ví dụ VN123`;
    if (!f.from || !f.to) return `${c}nhập nơi đi và nơi đến`;
    if (!ngayThat(f.departDate) || !gioThat(f.departTime)) return `${c}nhập ngày và giờ cất cánh`;
    if (f.arriveTime && (!gioThat(f.arriveTime) || !ngayThat(f.arriveDate ?? ''))) return `${c}ngày hoặc giờ hạ cánh chưa đúng`;
  }
  if (!v.passengers.length || v.passengers.some((p) => !p.name)) return 'Nhập họ tên hành khách';
  if (noiDungVe(v, true).length > VE_TOI_DA_KY_TU) return 'Thông tin vé dài quá 2.000 ký tự, bạn chia hành khách thành nhiều vé nhé';
  return null;
}

/** Nội dung tin khách nhận. `capNhat`: vé này đã gửi trước đó, gửi lại bản mới. */
export function noiDungVe(v: VeMayBay, capNhat = false): string {
  const dong = [`${TIEU_DE_VE}${capNhat ? ' (CẬP NHẬT)' : ''}`, `Hãng bay: ${v.airline}`, `Mã đặt chỗ: ${v.pnr}`];
  v.flights.forEach((f, i) => {
    dong.push('', `${v.flights.length > 1 ? `Chuyến ${i + 1}` : 'Chuyến bay'}: ${f.flightNo}`, `${f.from} → ${f.to}`, `Cất cánh: ${f.departTime} ngày ${ngayVN(f.departDate)}`);
    if (f.arriveTime) dong.push(`Hạ cánh: ${f.arriveTime} ngày ${ngayVN(f.arriveDate ?? f.departDate)}`);
  });
  dong.push('', 'Hành khách:', ...v.passengers.map((p, i) => `${i + 1}. ${p.name}${p.ticketNo ? ` (số vé ${p.ticketNo})` : ''}`));
  if (v.baggage) dong.push('', `Hành lý: ${v.baggage}`);
  if (v.note) dong.push('', `Lưu ý: ${v.note}`);
  dong.push('', 'Giờ bay theo giờ địa phương. Bạn kiểm tra giúp họ tên trên vé khớp giấy tờ tuỳ thân nhé.');
  const link = HANG_BAY[v.airline];
  if (link) dong.push(`Xem lại vé và làm thủ tục trực tuyến tại trang của hãng: ${link}`);
  return dong.join('\n');
}

export type DonTour = { id: string; departureDate: string | null; returnDate: string | null };

/** Vé có chuyến bay từ trước ngày khởi hành 1 ngày tới sau ngày về 1 ngày. Đơn chưa có ngày đi thì trả null (không biết). */
export function khopNgayDon(v: Pick<VeMayBay, 'flights'>, d: DonTour): boolean | null {
  if (!d.departureDate) return null;
  const lech = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
  const [tu, den] = [lech(d.departureDate, -1), lech(d.returnDate ?? d.departureDate, 1)];
  return v.flights.some((f) => f.departDate >= tu && f.departDate <= den);
}

/** Đơn chọn sẵn cho vé: chỉ khi chắc (đúng một đơn khớp ngày bay, hoặc khách chỉ có một đơn chưa rõ ngày). Còn lại để sale chọn. */
export function goiYDon(v: Pick<VeMayBay, 'flights'>, ds: DonTour[]): string | null {
  const khop = ds.filter((d) => khopNgayDon(v, d));
  if (khop.length) return khop.length === 1 ? khop[0].id : null;
  return ds.length === 1 && !ds[0].departureDate ? ds[0].id : null;
}

/** Mã đặt chỗ kèm họ tên đủ để mở vé trên trang hãng: không đưa vào lời nhắc gửi cho AI. */
export const cheVe = (text: string) => (text.startsWith(TIEU_DE_VE) ? '[Nhân viên đã gửi thông tin vé máy bay cho khách]' : text);
