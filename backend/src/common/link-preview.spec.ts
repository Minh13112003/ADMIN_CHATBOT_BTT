import { docTheMeta, giaiMa, ipNoiBo, linkHopLe } from './link-preview';

describe('giaiMa', () => {
  it('giải mã ký tự hex Facebook dùng cho chữ có dấu', () => {
    expect(giaiMa('8K l&#x1b0;&#x1ee3;t xem &#xb7; 294 c&#x1ea3;m x&#xfa;c')).toBe('8K lượt xem · 294 cảm xúc');
    expect(giaiMa('&#x201c;&#x110;&#x1ea0;I TI&#x1ec6;C&#x201d; &#x1f389;')).toBe('“ĐẠI TIỆC” 🎉');
  });
  it('giải mã thập phân, tên, và chỉ một lượt', () => {
    expect(giaiMa('Ti&#7871;ng Vi&#7879;t &amp; &quot;a&quot; &lt;b&gt;&nbsp;c')).toBe('Tiếng Việt & "a" <b> c');
    expect(giaiMa('&amp;#x1b0;')).toBe('&#x1b0;');
    expect(giaiMa('&#xd800; &foo;')).toBe('&#xd800; &foo;');
  });
});

describe('linkHopLe', () => {
  it('chỉ nhận https tên miền công khai', () => {
    expect(linkHopLe('https://benthanhtourist.com/tour/a?item=1')?.hostname).toBe('benthanhtourist.com');
    expect(linkHopLe('http://benthanhtourist.com')).toBeNull();
    expect(linkHopLe('https://localhost/x')).toBeNull();
    expect(linkHopLe('https://127.0.0.1/x')).toBeNull();
    expect(linkHopLe('https://10.0.0.5/x')).toBeNull();
    expect(linkHopLe('https://[::1]/x')).toBeNull();
    expect(linkHopLe('https://a:b@site.com/')).toBeNull();
    expect(linkHopLe('https://site.com:8443/')).toBeNull();
    expect(linkHopLe('khong phai link')).toBeNull();
  });
});

describe('ipNoiBo', () => {
  it('nhận ra dải nội bộ', () => {
    for (const ip of ['10.1.2.3', '172.20.0.1', '192.168.1.1', '127.0.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) expect(ipNoiBo(ip)).toBe(true);
    for (const ip of ['14.225.1.1', '8.8.8.8', '2001:4860::8888']) expect(ipNoiBo(ip)).toBe(false);
  });
});

describe('docTheMeta', () => {
  const url = 'https://benthanhtourist.com/tour/thuong-hai';
  it('đọc thẻ og, giải mã ký tự, ảnh tương đối thành tuyệt đối', () => {
    const html = `<html><head><title>Bỏ qua</title>
      <meta property="og:title" content="Du lịch Thượng Hải &amp; Hàng Châu">
      <meta content='Tour 1 ngày tự do' property='og:description'>
      <meta property="og:image" content="/anh/thuong-hai.jpg">
      <meta property="og:site_name" content="BenThanh Tourist"></head></html>`;
    expect(docTheMeta(html, url)).toEqual({ url, site: 'BenThanh Tourist', title: 'Du lịch Thượng Hải & Hàng Châu', description: 'Tour 1 ngày tự do', image: 'https://benthanhtourist.com/anh/thuong-hai.jpg' });
  });
  it('thiếu og thì dùng <title> và meta description; ảnh http bị bỏ', () => {
    const html = '<title> Trang chủ </title><meta name="description" content="Mô tả"><meta property="og:image" content="http://x.com/a.jpg">';
    expect(docTheMeta(html, url)).toEqual({ url, site: 'benthanhtourist.com', title: 'Trang chủ', description: 'Mô tả', image: null });
  });
});
