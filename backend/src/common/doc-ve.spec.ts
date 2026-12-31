import { docVe, linkTaiVe, type KetQuaDocVe } from './doc-ve';
import { ngayExcel } from './office';

const NAY = '2026-12-31';
const doc = (s: string) => {
  const k = docVe(s, NAY);
  if ('loi' in k) throw new Error(k.loi);
  return k as KetQuaDocVe;
};
const loi = (s: string) => { const k = docVe(s, NAY); return 'loi' in k ? k.loi : `ĐỌC ĐƯỢC ${JSON.stringify(k.ve)}`; };

describe('Đọc vé máy bay từ chữ', () => {
  it('Vietnam Airlines, 2 khách, khứ hồi (chữ OCR dính cột, dính danh xưng)', () => {
    const k = doc(`*Vietnam Airlines
VÉ ĐIỆN TỬ VÀ XÁC NHẬN HÀNH TRÌNH
Mã đặt chỗ: KQ7TMB
Hành khách: NGUYEN/THI HOAMS             Số vé: 738 2401234567
Hành khách: TRAN/VAN NAM MR               Số vé: 738 2401234568
Chuyến bay              Khởi hành               Đền                       Hạng
VN300                     SGN 00:15 14JAN2027NRT 08:05 14JAN2027 Phé thông
VN301                         NRT 09:30 18JAN2027 SGN 14:30 18JAN2027 Phd thông
Hành lý: 2 kiện 23 kg ký gửi, 10 kg xách tay`);
    expect(k.thieu).toBeNull();
    expect(k.ve).toMatchObject({
      airline: 'Vietnam Airlines', pnr: 'KQ7TMB', baggage: '2 kiện 23 kg ký gửi, 10 kg xách tay',
      passengers: [{ name: 'NGUYEN THI HOA', ticketNo: '7382401234567' }, { name: 'TRAN VAN NAM', ticketNo: '7382401234568' }],
      flights: [
        { flightNo: 'VN300', from: 'TP.HCM (SGN)', to: 'Tokyo Narita (NRT)', departDate: '2027-01-14', departTime: '00:15', arriveDate: '2027-01-14', arriveTime: '08:05' },
        { flightNo: 'VN301', from: 'Tokyo Narita (NRT)', to: 'TP.HCM (SGN)', departDate: '2027-01-18', departTime: '09:30', arriveTime: '14:30' },
      ],
    });
    expect(k.ve.flights).toHaveLength(2);
  });
  it('Vietjet: tên kèm danh xưng tiếng Việt, tên thành phố thay mã sân bay', () => {
    const k = doc(`vietjetair.com
Xác nhận đặt chỗ / Booking confirmation
Mã đặt chỗ (Reservation number): D3XK9P
1. Thông tin hành khách
Tên hành khách                                      Hành lý
LE THI MAI, Bà                                         20kg
PHAM GIA BAO, Bé trai                              7kg
2. Thông tin chuyến bay
Chuyến bay              Ngày                       Khởi hành                Đến
VJ122                       15/02/2027                 06:10 - TP. Hồ Chí Minh   08:20 - Hà Nội
VJ137                        19/02/2027                 21:35 - Hà Nội             23:45 - TP. Hồ Chí Minh`);
    expect(k.thieu).toBeNull();
    expect(k.ve.passengers.map((x) => x.name)).toEqual(['LE THI MAI', 'PHAM GIA BAO']);
    expect(k.ve.flights).toMatchObject([{ flightNo: 'VJ122', from: 'TP.HCM (SGN)', to: 'Hà Nội (HAN)', departTime: '06:10', arriveTime: '08:20' }, { flightNo: 'VJ137', from: 'Hà Nội (HAN)', departDate: '2027-02-19' }]);
  });
  it('thẻ lên máy bay: giờ lên máy bay không phải giờ cất cánh', () => {
    const k = doc(`Bamboo Airways
Boarding Pass / Thẻ lên máy bay
Name: DO QUANG HUY                         PNR: X8LMN2
Flight: QH 204                                       Date: 20 Mar 2027
From: Ho Chi Minh City (SGN)                    To: Ha Noi (HAN)
Boarding time: 12:25
Departure: 13:05                              Arrival: 15:15
Seat: 12A                                     Gate: 7`);
    expect(k.thieu).toBeNull();
    expect(k.ve).toMatchObject({ airline: 'Bamboo Airways', pnr: 'X8LMN2', passengers: [{ name: 'DO QUANG HUY' }], flights: [{ flightNo: 'QH204', departDate: '2027-03-20', departTime: '13:05', arriveTime: '15:15' }] });
  });
  it('mã hệ thống đặt vé: ngày không năm, giờ viết liền, cặp sân bay liền', () => {
    const k = doc(`RECORD LOCATOR QWERTZ
 1.1PHAM/MINH ANH MR
 1  VN 253 Y 14JAN HANSGN HK1 1500 1715
 FLIGHT TICKET`);
    expect(k.ve).toMatchObject({ pnr: 'QWERTZ', flights: [{ flightNo: 'VN253', from: 'Hà Nội (HAN)', to: 'TP.HCM (SGN)', departDate: '2027-01-14', departTime: '15:00', arriveTime: '17:15' }] });
  });
  it('ngày và nơi đi nằm phía trên số hiệu chuyến bay', () => {
    const k = doc(`E-TICKET
Booking reference: AB12CD
Passenger name
MR NGUYEN VAN VINH
Thứ Sáu, 15 tháng 1, 2027
Đà Nẵng (DAD) 07:30
Hà Nội (HAN) 08:50
VN160
Thứ Hai, 18 tháng 1, 2027
Hà Nội (HAN) 19:00
Đà Nẵng (DAD) 20:20
VN183`);
    expect(k.ve.passengers).toEqual([{ name: 'NGUYEN VAN VINH' }]);
    expect(k.ve.flights).toMatchObject([{ flightNo: 'VN160', from: 'Đà Nẵng (DAD)', to: 'Hà Nội (HAN)', departDate: '2027-01-15', departTime: '07:30' }, { flightNo: 'VN183', from: 'Hà Nội (HAN)', to: 'Đà Nẵng (DAD)', departDate: '2027-01-18', departTime: '19:00' }]);
  });
  it('số hiệu canh giữa hàng bảng nhiều dòng: không ghép nhầm ngày của chuyến kia', () => {
    const k = doc(`Vietnam Airlines
Mã đặt chỗ / Booking reference: KQ7TMB
Hành khách\tSố vé
NGUYEN THI HOA\t738-2401234567
Chuyến bay\tKhởi hành\tĐến\tHạng
TP. Hồ Chí Minh (SGN)\tTokyo Narita (NRT)
VN300\t00:15\t08:05\tPhổ thông
14/01/2027\t14/01/2027
Tokyo Narita (NRT)\tTP. Hồ Chí Minh (SGN)
VN301\t09:30\t14:30\tPhổ thông
18/01/2027\t18/01/2027`);
    expect(k.thieu).toBeNull();
    expect(k.ve.flights).toMatchObject([{ from: 'TP.HCM (SGN)', to: 'Tokyo Narita (NRT)', departDate: '2027-01-14', departTime: '00:15' }, { from: 'Tokyo Narita (NRT)', to: 'TP.HCM (SGN)', departDate: '2027-01-18', departTime: '09:30' }]);
  });
  it('bảng Excel, bỏ qua ngày sinh và ngày xuất vé', () => {
    const k = doc('VÉ MÁY BAY\nNgày xuất vé: 20/12/2026\nSTT\tHọ và tên\tNgày sinh\tMã đặt chỗ\n1\tNguyễn Văn An\t01/02/1990\tZX81QA\n2\tTrần Thị Bình\t03/04/1992\tZX81QA\n\nChuyến bay\tTừ\tĐến\tNgày\tGiờ đi\tGiờ đến\nVJ81\tSGN\tBKK\t10/02/2027\t22:50\t00:20');
    expect(k.ve).toMatchObject({ pnr: 'ZX81QA', passengers: [{ name: 'NGUYỄN VĂN AN' }, { name: 'TRẦN THỊ BÌNH' }], flights: [{ flightNo: 'VJ81', departDate: '2027-02-10', arriveDate: '2027-02-11' }] });
    expect(k.canhBao.join()).toContain('ngày hôm sau');
  });
  it('thiếu giờ bay: vẫn đọc phần có, báo chỗ thiếu', () => {
    const k = doc('Vietnam Airlines flight\nMã đặt chỗ: KQ7TMB\nHành khách: NGUYEN VAN A\nVN123 SGN - HAN 14/01/2027');
    expect(k.thieu).toContain('giờ cất cánh');
    expect(k.ve.flights[0].departDate).toBe('2027-01-14');
  });
  it('vé đã bay thì cảnh báo', () => expect(doc('Vietnam Airlines\nPNR: KQ7TMB\nName: NGUYEN VAN A\nVN123 SGN 08:00 HAN 10:10 14/01/2026').canhBao).toContain('Ngày bay đã qua'));

  it('không phải vé máy bay thì từ chối', () => {
    expect(loi('HOÁ ĐƠN THANH TOÁN\nTour Phú Quốc 3N2Đ\nMã đơn: HD20270115\nKhách: Nguyễn Văn A\nSố tiền: 5.990.000 đ\nNgày 15/01/2027 08:30')).toContain('không giống vé máy bay');
    expect(loi('PHIẾU XÁC NHẬN KHÁCH SẠN\nMã đặt chỗ: HT55AB\nKhách hàng: NGUYEN VAN A\nNhận phòng 14:00 15/01/2027')).toContain('không giống vé máy bay');
    expect(loi('CĂN CƯỚC CÔNG DÂN\nHọ và tên: NGUYỄN VĂN A\nNgày sinh 01/01/1990\nCó giá trị đến 01/01/2030')).toContain('không giống vé máy bay');
    expect(loi('Lịch trình tour Nhật Bản 5N4Đ\nHãng hàng không Vietnam Airlines\nVN300 SGN-NRT 00:15 08:05\nVN301 NRT-SGN 09:30 14:30')).toContain('lịch bay của chương trình tour');
    expect(loi('  \n .')).toContain('Không đọc được chữ');
  });
  it('file gộp vé nhiều khách thì từ chối để không gửi nhầm', () => {
    expect(loi('Vé máy bay Vietjet\nHọ tên\tMã đặt chỗ\tChuyến bay\nNguyễn Văn An\tAAA111\tVJ122\nTrần Thị Bình\tBBB222\tVJ122\nLê Văn Cường\tCCC333\tVJ122')).toContain('nhiều khách');
  });
});

describe('Link vé', () => {
  const l = (s: string) => linkTaiVe(new URL(s)).toString();
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
  it('đổi link chia sẻ thành link tải file', () => {
    expect(l(`https://docs.google.com/document/d/${id}/edit?usp=sharing`)).toBe(`https://docs.google.com/document/d/${id}/export?format=docx`);
    expect(l(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`)).toBe(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`);
    expect(l(`https://drive.google.com/file/d/${id}/view`)).toBe(`https://drive.google.com/uc?export=download&id=${id}`);
    expect(l('https://congty.sharepoint.com/:w:/g/abc?e=1')).toContain('download=1');
    expect(l('https://vidu.vn/ve.pdf')).toBe('https://vidu.vn/ve.pdf');
  });
});

it('ngày giờ Excel', () => {
  expect(ngayExcel(46399, true, false)).toBe('12/01/2027');
  expect(ngayExcel(46399.34375, true, true)).toBe('12/01/2027 08:15');
  expect(ngayExcel(0.34375, false, true)).toBe('08:15');
});
