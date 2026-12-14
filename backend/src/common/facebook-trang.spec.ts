import { docBaiViet, docBinhLuan, laIdFacebook } from './facebook';

describe('dữ liệu bài viết và bình luận', () => {
  it('chặn mã lạ', () => {
    expect(laIdFacebook('123_456')).toBe(true);
    expect(laIdFacebook('123/../me')).toBe(false);
    expect(laIdFacebook('me')).toBe(false);
  });
  it('đọc bài viết', () => {
    const [b] = docBaiViet([{ id: '1_2', message: ' Chào ', created_time: '2026-12-01T00:00:00+0000', comments: { summary: { total_count: 3 } }, full_picture: 'javascript:x' }]);
    expect(b).toMatchObject({ noiDung: 'Chào', soBinhLuan: 3, anh: null });
  });
  it('đọc bình luận kèm trả lời, nhận ra tin của Trang', () => {
    const [c] = docBinhLuan([{ id: '2_3', message: 'Giá?', from: { id: '9', name: 'An' }, can_reply_privately: true, comments: { data: [{ id: '2_4', from: { id: 'P', name: 'BTT' }, message: 'Dạ' }] } }, {}], 'P');
    expect(c).toMatchObject({ nguoi: 'An', cuaTrang: false, nhanRiengDuoc: true });
    expect(c.traLoi[0].cuaTrang).toBe(true);
  });
});
