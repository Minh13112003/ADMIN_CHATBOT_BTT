import sharp from 'sharp';
import { chuanBiSticker, MAX_STICKER_BYTES } from './stickers';

export async function webpDong() {
  const pixels = Buffer.alloc(16 * 32 * 4);
  for (let i = 0; i < 16 * 32; i++) {
    pixels[i * 4 + (i < 256 ? 0 : 1)] = 255;
    pixels[i * 4 + 3] = i % 16 < 4 ? 0 : 255;
  }
  return sharp(pixels, { raw: { width: 16, height: 32, channels: 4, pageHeight: 16 } })
    .webp({ lossless: true, delay: [100, 200], loop: 0 }).toBuffer();
}

describe('sticker WebP', () => {
  it('WebP động bị từ chối: máy chủ không tự mã hoá GIF động', async () => {
    await expect(chuanBiSticker(await webpDong(), 'xin-chao.webp')).rejects.toThrow('file GIF');
  });

  it('WebP tĩnh không bị mô tả thành ảnh động; thu nhỏ về 512', async () => {
    const image = await sharp({ create: { width: 700, height: 350, channels: 4, background: '#ff000080' } }).webp().toBuffer();
    expect(await chuanBiSticker(image)).toMatchObject({ animated: false, width: 512, height: 256 });
  });

  it('GIF động tải lên được giữ nguyên bản gốc để gửi, vẫn tạo WebP để hiện trên trang', async () => {
    const gif = await sharp(await webpDong(), { animated: true }).gif({ loop: 0 }).toBuffer();
    const s = await chuanBiSticker(gif, 'ami_01.gif');
    expect(s.gif.equals(gif)).toBe(true);
    expect(s).toMatchObject({ name: 'ami_01', animated: true, width: 16, height: 16 });
    expect((await sharp(s.webp, { animated: true }).metadata()).pages).toBe(2);
  });

  it('GIF động lớn hơn 512 px vẫn giữ bản gốc, không mã hoá lại', async () => {
    const goc = await sharp(await webpDong(), { animated: true }).resize({ width: 600, height: 600 }).gif({ loop: 0 }).toBuffer();
    const s = await chuanBiSticker(goc, 'to-dong.gif');
    expect(s.gif.equals(goc)).toBe(true);
    expect(s).toMatchObject({ animated: true, width: 600, height: 600 });
  });

  it('GIF tĩnh lớn hơn 512 px thì thu nhỏ, không giữ bản gốc', async () => {
    const gif = await sharp({ create: { width: 800, height: 400, channels: 4, background: 'red' } }).gif().toBuffer();
    const s = await chuanBiSticker(gif, 'to.gif');
    expect(s.gif.equals(gif)).toBe(false);
    expect(s).toMatchObject({ width: 512, height: 256 });
  });

  it('từ chối giả đuôi, file hỏng và quá dung lượng', async () => {
    await expect(chuanBiSticker(Buffer.from('<svg/>'), 'x.webp')).rejects.toThrow('WebP');
    await expect(chuanBiSticker(Buffer.from('RIFFxxxxWEBPbad'))).rejects.toThrow('Không đọc được');
    await expect(chuanBiSticker(Buffer.alloc(MAX_STICKER_BYTES + 1))).rejects.toThrow('5 MB');
  });
});
