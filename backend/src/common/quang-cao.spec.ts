import { laTinQuangCao } from './quang-cao';
import { doiGapNhanVien } from './text';

const BAO_HIEM = `Bên em là đơn vị chuyên khai thác bảo hiểm du lịch cho thị trường Nhật Bản. Em muốn kết nối đề xuất hợp tác cùng với đơn vị của mình:

🚩 Chương trình bảo hiểm thiết kế riêng cho khách hàng đi Nhật
🚩 Phí ưu đãi đặc biệt dành cho đơn vị khai thác lữ hành
🚩 Hỗ trợ y tế khẩn cấp, bảo vệ tài sản, hủy chuyến, tai nạn cá nhân, vận chuyển cấp cứu và hỗ trợ toàn cầu 24/7/365

Nhờ anh/chị chuyển thông tin này giúp em đến bộ phận liên quan để hai bên trao đổi thêm nhé.`;

describe('laTinQuangCao', () => {
  it('tin mời bảo hiểm thật: trước đây bị báo nhân viên vì có "tai nạn", "cấp cứu"', () => {
    expect(doiGapNhanVien(BAO_HIEM)).toBe(true);
    expect(laTinQuangCao(BAO_HIEM)).toBe(true);
    expect(laTinQuangCao(BAO_HIEM.normalize('NFD'))).toBe(true);
  });

  it.each([
    'Chào shop, bên em chuyên chạy quảng cáo Facebook, tăng tương tác cho fanpage, chi phí chỉ từ 500k mỗi tháng ạ',
    'Dạ em chào anh chị, công ty em cung cấp xe du lịch 16-45 chỗ, chiết khấu cao cho đối tác lữ hành ạ',
    'Chúng tôi là đơn vị thiết kế website du lịch, xin gửi anh chị hồ sơ năng lực để tham khảo',
    'ben em cung cap sim du lich quoc te, muon hop tac lau dai voi cong ty minh, chiet khau 30%',
  ])('quảng cáo: %s', (t) => expect(laTinQuangCao(t)).toBe(true));

  it.each([
    'Cho tôi gặp nhân viên',
    'Tour Nhật tháng 3 giá sao ạ, có bao gồm bảo hiểm du lịch và hỗ trợ y tế khẩn cấp không bạn',
    'Người nhà em đi tour bên mình bị tai nạn ở Nhật, đang cấp cứu ở bệnh viện, bên em cần hỗ trợ gấp',
    'Công ty em muốn tổ chức tour cho 50 nhân viên, bên mình có chương trình hợp tác hay chiết khấu gì không ạ',
    'Công ty mình đang cần đi Đà Nẵng 40 người, có giá ưu đãi dành cho đoàn doanh nghiệp không em',
    'Bên em lỡ chuyến bay rồi, chị chuyển giúp thông tin này tới bộ phận phụ trách giùm em với ạ, gấp lắm',
    'Bên em chuyển tiền rồi mà chưa thấy ai xác nhận, nhờ chuyển thông tin này cho bộ phận liên quan giúp',
    'Em bên đại lý ở Cần Thơ, muốn hợp tác gửi khách ghép đoàn qua công ty mình, chiết khấu thế nào ạ',
    'Bên em cung cấp hộ chiếu với hình rồi đó, khi nào có visa thì báo em với nhé chị, em cảm ơn nhiều',
    'Bên em chuyên cung cấp dịch vụ hợp tác',
  ])('không phải quảng cáo: %s', (t) => expect(laTinQuangCao(t)).toBe(false));
});
