jest.mock('dns/promises', () => ({ lookup: jest.fn() }));
import { lookup } from 'dns/promises';
import { BadRequestException } from '@nestjs/common';
import { LinkPreviewController } from './link-preview.controller';

const html = (s: string) => new Response(s, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });

describe('LinkPreviewController', () => {
  const fetchGoc = global.fetch;
  afterEach(() => { global.fetch = fetchGoc; jest.resetAllMocks(); });

  it('đọc thẻ og của trang và lưu tạm, lần sau không tải lại', async () => {
    (lookup as jest.Mock).mockResolvedValue([{ address: '14.225.1.1', family: 4 }]);
    const f = jest.fn().mockResolvedValue(html('<meta property="og:title" content="Tour Thượng Hải"><meta property="og:image" content="https://cdn.btt.vn/a.jpg">'));
    global.fetch = f as unknown as typeof fetch;
    const ctl = new LinkPreviewController();
    const the = await ctl.xem('https://benthanhtourist.com/tour/a');
    expect(the).toMatchObject({ title: 'Tour Thượng Hải', image: 'https://cdn.btt.vn/a.jpg', site: 'benthanhtourist.com' });
    await ctl.xem('https://benthanhtourist.com/tour/a');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('tên miền trỏ về IP nội bộ: không tải, trả thẻ trống', async () => {
    (lookup as jest.Mock).mockResolvedValue([{ address: '10.0.0.5', family: 4 }]);
    const f = jest.fn();
    global.fetch = f as unknown as typeof fetch;
    const the = await new LinkPreviewController().xem('https://noi-bo.example.com/');
    expect(f).not.toHaveBeenCalled();
    expect(the.title).toBeNull();
  });

  it('chuyển hướng sang http hoặc địa chỉ nội bộ thì dừng', async () => {
    (lookup as jest.Mock).mockResolvedValue([{ address: '14.225.1.1', family: 4 }]);
    const f = jest.fn().mockResolvedValue(new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } }));
    global.fetch = f as unknown as typeof fetch;
    const the = await new LinkPreviewController().xem('https://rut-gon.example.com/x');
    expect(f).toHaveBeenCalledTimes(1);
    expect(the.title).toBeNull();
  });

  it('link không phải https thì báo lỗi 400', async () => {
    await expect(new LinkPreviewController().xem('http://benthanhtourist.com')).rejects.toBeInstanceOf(BadRequestException);
  });
});
