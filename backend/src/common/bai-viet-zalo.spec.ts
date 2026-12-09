import { BAI_LINK_MAC_DINH, dungBaiViet, htmlSangChu } from './bai-viet-zalo';

describe('dungBaiViet', () => {
  const ok = { title: 'Tour Đà Lạt', author: 'Sale A', description: 'Mô tả', coverUrl: 'https://a.vn/b.jpg', blocks: [{ type: 'text', content: 'Xin chào' }, { type: 'image', url: 'https://a.vn/c.jpg' }] };
  it('luôn tạo ở trạng thái ẩn, chỉ chữ và ảnh', () => {
    const r = dungBaiViet(ok);
    expect('body' in r && r.body).toMatchObject({ type: 'normal', status: 'hide', tracking_link: BAI_LINK_MAC_DINH, cover: { cover_type: 'photo', photo_url: 'https://a.vn/b.jpg' } });
    expect('body' in r && r.body.body).toEqual([{ type: 'text', content: 'Xin chào' }, { type: 'image', url: 'https://a.vn/c.jpg' }]);
  });
  it('bỏ đoạn chữ trống, báo lỗi khi hết nội dung', () => {
    expect(dungBaiViet({ ...ok, blocks: [{ type: 'text', content: '   ' }] })).toEqual({ loi: 'Thêm ít nhất một đoạn chữ hoặc một ảnh vào nội dung' });
  });
  it('từ chối ảnh không phải https, link javascript, khối lạ', () => {
    expect('loi' in dungBaiViet({ ...ok, coverUrl: 'http://a.vn/b.jpg' })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, coverUrl: 'javascript:alert(1)' })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, blocks: [{ type: 'image', url: 'ftp://x/y.jpg' }] })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, blocks: [{ type: 'product', url: 'https://a.vn' }] })).toBe(true);
  });
  it('giới hạn tiêu đề 150, tác giả 50, mô tả 300', () => {
    expect('loi' in dungBaiViet({ ...ok, title: 'a'.repeat(151) })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, author: 'a'.repeat(51) })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, description: 'a'.repeat(301) })).toBe(true);
    expect('body' in dungBaiViet({ ...ok, title: 'a'.repeat(150), author: 'a'.repeat(50), description: 'a'.repeat(300) })).toBe(true);
  });
  it('thiếu tiêu đề hoặc tác giả thì báo lỗi', () => {
    expect(dungBaiViet({ ...ok, title: ' ' })).toEqual({ loi: 'Nhập tiêu đề bài viết' });
    expect(dungBaiViet({ ...ok, author: '' })).toEqual({ loi: 'Nhập tên tác giả' });
  });
});

describe('htmlSangChu', () => {
  it('bỏ thẻ p, giữ ngắt đoạn', () => {
    expect(htmlSangChu('<p>Một</p>\n\n<p>Hai</p>')).toBe('Một\n\nHai');
  });
  it('đổi br thành xuống dòng, bỏ thẻ khác và giải mã ký tự', () => {
    expect(htmlSangChu('<p>A &amp; B<br/>C <b>đậm</b> &lt;x&gt;</p>')).toBe('A & B\nC đậm <x>');
  });
  it('bỏ cả thẻ script lạ, chỉ còn chữ', () => {
    expect(htmlSangChu('<p onclick="x()">Chào</p>')).toBe('Chào');
  });
  it('chữ thường không đổi', () => {
    expect(htmlSangChu('Không có thẻ')).toBe('Không có thẻ');
  });
});
