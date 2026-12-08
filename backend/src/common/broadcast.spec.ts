import { catChu, chaoKhach, linkBaiHopLe, loiNoiDung, lyDoKhongGui, tachTinTruyenThong, tiLeQuanTam, tinBaiViet } from './broadcast';

describe('gửi quảng cáo đồng loạt', () => {
  const bayGio = new Date('2026-11-30T05:00:00Z');
  it('Facebook chỉ gửi được trong 24 giờ từ tin cuối của khách; kênh khác luôn gửi được', () => {
    expect(lyDoKhongGui('FACEBOOK', new Date('2026-11-29T06:00:00Z'), bayGio)).toBeNull();
    expect(lyDoKhongGui('FACEBOOK', new Date('2026-11-29T04:00:00Z'), bayGio)).toMatch(/24 giờ/);
    expect(lyDoKhongGui('FACEBOOK', null, bayGio)).toMatch(/24 giờ/);
    expect(lyDoKhongGui('ZALO', null, bayGio)).toBeNull();
    expect(lyDoKhongGui('WEB', null, bayGio)).toBeNull();
  });
  it('kiểm tra nội dung', () => {
    expect(loiNoiDung('', false, 3)).toMatch(/Nhập nội dung/);
    expect(loiNoiDung('', true, 3)).toMatch(/Zalo bắt buộc/);
    expect(loiNoiDung('a'.repeat(1001), false, 3)).toMatch(/1000/);
    expect(loiNoiDung('Ưu đãi Tết', false, 0)).toMatch(/ít nhất 1/);
    expect(loiNoiDung('Ưu đãi Tết', false, 501)).toMatch(/500/);
    expect(loiNoiDung('Ưu đãi Tết', true, 10)).toBeNull();
  });
  it('tách tiêu đề và nội dung cho tin truyền thông Zalo', () => {
    expect(tachTinTruyenThong('Ưu đãi Tết 2027\nGiảm 2 triệu tour Nhật Bản')).toEqual({ tieuDe: 'Ưu đãi Tết 2027', noiDung: 'Giảm 2 triệu tour Nhật Bản' });
    expect(tachTinTruyenThong('Chỉ một dòng')).toEqual({ tieuDe: 'Chỉ một dòng', noiDung: '' });
    const dai = tachTinTruyenThong(`${'Tour Nhật Bản mùa hoa anh đào '.repeat(5)}\nĐăng ký ngay`);
    expect(dai.tieuDe.length).toBeLessThanOrEqual(101);
    expect(dai.tieuDe.endsWith('…')).toBe(true);
    expect(dai.noiDung.endsWith('Đăng ký ngay')).toBe(true);
  });
  it('tỉ lệ khách quan tâm tính trên số tin gửi thành công', () => {
    expect(tiLeQuanTam(3, 12)).toBe(25);
    expect(tiLeQuanTam(0, 0)).toBeNull();
  });
});

describe('gửi bài viết Zalo', () => {
  it('chaoKhach đổi mọi {tên khách}, tên trống thì gọi "bạn"', () => {
    expect(chaoKhach('Chào {tên khách}, gửi {tên khách} bài mới', '  Minh ')).toBe('Chào Minh, gửi Minh bài mới');
    expect(chaoKhach('Chào {tên khách}!', '')).toBe('Chào bạn!');
    expect(chaoKhach('Không có tên', 'Minh')).toBe('Không có tên');
  });

  it('tinBaiViet ghép lời chào và từng bài, bỏ lời chào trống', () => {
    const bai = [{ title: 'Tour Nhật', link: 'https://post.oa.zalo.me/d/1?id=a' }, { title: 'Tour Hàn ', link: 'https://post.oa.zalo.me/d/1?id=b' }];
    expect(tinBaiViet('Chào Minh', bai)).toBe('Chào Minh\n\nTour Nhật\nhttps://post.oa.zalo.me/d/1?id=a\n\nTour Hàn\nhttps://post.oa.zalo.me/d/1?id=b');
    expect(tinBaiViet('  ', bai.slice(0, 1))).toBe('Tour Nhật\nhttps://post.oa.zalo.me/d/1?id=a');
  });

  it('linkBaiHopLe chỉ nhận link https của zalo.me', () => {
    expect(linkBaiHopLe('https://post.oa.zalo.me/d/123?id=abc')).toBe(true);
    expect(linkBaiHopLe('http://post.oa.zalo.me/d/123')).toBe(false);
    expect(linkBaiHopLe('https://zalo.me.evil.com/x')).toBe(false);
    expect(linkBaiHopLe('https://evilzalo.me/x')).toBe(false);
    expect(linkBaiHopLe('không phải link')).toBe(false);
  });

  it('catChu cắt và thêm dấu ba chấm', () => {
    expect(catChu('abc  def', 10)).toBe('abc def');
    expect(catChu('abcdefghijk', 5)).toBe('abcd…');
  });
});
