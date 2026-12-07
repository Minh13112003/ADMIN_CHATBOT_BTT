import { htmlSangChu } from './bai-viet-zalo';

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
