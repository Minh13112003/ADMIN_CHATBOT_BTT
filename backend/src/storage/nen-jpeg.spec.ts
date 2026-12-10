import sharp from 'sharp';
import { randomBytes } from 'crypto';
import { nenJpeg } from './attachments.service';

describe('nenJpeg (ảnh gửi Zalo tối đa 1 MB)', () => {
  it('nén ảnh PNG nhiễu hơn 1 MB thành JPEG dưới 1 MB', async () => {
    const w = 1400, h = 1400;
    const png = await sharp(randomBytes(w * h * 3), { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
    expect(png.length).toBeGreaterThan(1024 * 1024);
    const ra = await nenJpeg(png, 1024 * 1024);
    expect(ra).not.toBeNull();
    expect(ra!.length).toBeLessThanOrEqual(1024 * 1024);
    expect((await sharp(ra!).metadata()).format).toBe('jpeg');
  });

  it('đổi WebP sang JPEG', async () => {
    const webp = await sharp({ create: { width: 200, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).webp().toBuffer();
    const ra = await nenJpeg(webp, 1024 * 1024);
    expect((await sharp(ra!).metadata()).format).toBe('jpeg');
  });

  it('không nén nổi xuống mức yêu cầu thì trả null', async () => {
    const w = 1200, h = 1200;
    const png = await sharp(randomBytes(w * h * 3), { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
    expect(await nenJpeg(png, 1000)).toBeNull();
  });
});
