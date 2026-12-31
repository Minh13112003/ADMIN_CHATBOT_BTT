import { cheVe, chuanHoaVe, loiVe, goiYDon, khopNgayDon, noiDungVe, type VeMayBay } from './ve-may-bay';

const VE: VeMayBay = {
  airline: ' Vietnam Airlines ',
  pnr: 'abc 123',
  passengers: [{ name: ' nguyễn  văn a ', ticketNo: '738-2412345678' }, { name: 'TRAN THI B', ticketNo: '' }],
  flights: [{ flightNo: 'vn 123', from: 'TP.HCM (SGN)', to: 'Hà Nội (HAN)', departDate: '2027-01-15', departTime: '08:30', arriveTime: '10:40' }],
  baggage: '7 kg xách tay',
  note: '',
};

describe('Thông tin vé máy bay', () => {
  it('chuẩn hoá mã, tên, ngày hạ cánh', () => {
    const v = chuanHoaVe(VE);
    expect(v).toMatchObject({ airline: 'Vietnam Airlines', pnr: 'ABC123', note: null });
    expect(v.passengers).toEqual([{ name: 'NGUYỄN VĂN A', ticketNo: '7382412345678' }, { name: 'TRAN THI B' }]);
    expect(v.flights[0]).toMatchObject({ flightNo: 'VN123', arriveDate: '2027-01-15' });
    expect(loiVe(v)).toBeNull();
  });
  it('tin gửi khách đủ thông tin, có link hãng', () => {
    const t = noiDungVe(chuanHoaVe(VE));
    for (const s of ['Mã đặt chỗ: ABC123', 'Chuyến bay: VN123', 'Cất cánh: 08:30 ngày 15/01/2027', 'Hạ cánh: 10:40 ngày 15/01/2027', '1. NGUYỄN VĂN A (số vé 7382412345678)', 'Hành lý: 7 kg', 'vietnamairlines.com']) expect(t).toContain(s);
    expect(t).not.toContain('Lưu ý:');
    expect(noiDungVe(chuanHoaVe(VE), true)).toMatch(/^THÔNG TIN VÉ MÁY BAY \(CẬP NHẬT\)/);
    expect(noiDungVe({ ...chuanHoaVe(VE), airline: 'Hãng lạ' })).not.toContain('http');
  });
  it.each([
    [{ pnr: 'AB' }, /Mã đặt chỗ/],
    [{ flights: [] }, /chuyến bay/],
    [{ passengers: [{ name: ' ' }] }, /hành khách/],
    [{ flights: [{ ...VE.flights[0], flightNo: '123' }] }, /số hiệu/],
    [{ flights: [{ ...VE.flights[0], departDate: '2027-02-30' }] }, /cất cánh/],
    [{ flights: [VE.flights[0], { ...VE.flights[0], arriveTime: '25:00' }] }, /Chuyến 2: .*hạ cánh/],
    [{ note: 'a'.repeat(2000) }, /2\.000/],
  ])('báo lỗi %#', (sua, loi) => expect(loiVe(chuanHoaVe({ ...VE, ...sua } as VeMayBay))).toMatch(loi));
  it('số hiệu hãng có chữ số (3K, 9G) hợp lệ', () => {
    for (const s of ['3K556', '9G101', 'VJ1123']) expect(loiVe(chuanHoaVe({ ...VE, flights: [{ ...VE.flights[0], flightNo: s }] }))).toBeNull();
  });
  it('không để mã đặt chỗ lọt vào lời nhắc AI', () => {
    expect(cheVe(noiDungVe(chuanHoaVe(VE), true))).not.toContain('ABC123');
    expect(cheVe('Dạ chào anh')).toBe('Dạ chào anh');
  });
});

describe('Gắn vé vào đơn tour', () => {
  const v = (d: string) => ({ flights: [{ flightNo: 'VN1', from: 'SGN', to: 'HAN', departDate: d, departTime: '08:00' }] });
  const don = (id: string, departureDate: string | null, returnDate: string | null = null) => ({ id, departureDate, returnDate });
  it('khớp ngày bay với ngày đi, ngày về của tour', () => {
    const d = don('a', '2027-01-15', '2027-01-18');
    expect(khopNgayDon(v('2027-01-14'), d)).toBe(true);
    expect(khopNgayDon(v('2027-01-19'), d)).toBe(true);
    expect(khopNgayDon(v('2027-03-01'), d)).toBe(false);
    expect(khopNgayDon(v('2027-03-01'), don('a', null))).toBeNull();
  });
  it('chỉ chọn sẵn đơn khi chắc chắn', () => {
    const [tq, thai] = [don('tq', '2027-01-15', '2027-01-20'), don('thai', '2027-03-01', '2027-03-05')];
    expect(goiYDon(v('2027-01-15'), [thai, tq])).toBe('tq');
    expect(goiYDon(v('2027-01-15'), [tq, don('b', '2027-01-15')])).toBeNull();
    expect(goiYDon(v('2027-06-01'), [tq])).toBeNull();
    expect(goiYDon(v('2027-06-01'), [don('c', null)])).toBe('c');
    expect(goiYDon(v('2027-06-01'), [])).toBeNull();
  });
});
