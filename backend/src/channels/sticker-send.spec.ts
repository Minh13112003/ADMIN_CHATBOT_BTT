import sharp from 'sharp';
import { ZaloService } from './zalo.service';
import { FacebookService } from './facebook.service';
import { anhTinhDeGui } from '../common/stickers';

// GIF 2 khung (đỏ / xanh), 16x16. Không import từ stickers.spec để khỏi chạy lại test bên đó.
async function webpDong() {
  const pixels = Buffer.alloc(16 * 32 * 4);
  for (let i = 0; i < 16 * 32; i++) { pixels[i * 4 + (i < 256 ? 0 : 1)] = 255; pixels[i * 4 + 3] = 255; }
  return sharp(pixels, { raw: { width: 16, height: 32, channels: 4, pageHeight: 16 } }).webp({ lossless: true, delay: [100, 200], loop: 0 }).toBuffer();
}

// Từ 2026-12-24 sticker / ảnh GIF gửi Zalo và Facebook là ảnh tĩnh (khung đầu), máy chủ không xử lý ảnh động.
describe('gửi sticker qua Zalo / Facebook dạng ảnh tĩnh', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });
  const gifDong = async () => ({
    data: await sharp(await webpDong(), { animated: true }).gif({ loop: 0 }).toBuffer(),
    type: 'image/gif', ext: 'gif', name: 'chao.gif', anh: true, linkGif: '/stickers/abc/gif?exp=1&sig=x',
  });

  it('GIF động thành PNG khung đầu, đổi tên và bỏ link GIF; tệp khác giữ nguyên', async () => {
    const tinh = await anhTinhDeGui(await gifDong());
    expect(tinh).toMatchObject({ type: 'image/png', ext: 'png', name: 'chao.png', linkGif: undefined });
    const meta = await sharp(tinh.data).metadata();
    expect(meta).toMatchObject({ format: 'png', width: 16, height: 16 });
    expect(meta.pages ?? 1).toBe(1);
    const jpg = { data: Buffer.from('x'), type: 'image/jpeg', name: 'a.jpg' };
    expect(await anhTinhDeGui(jpg)).toBe(jpg);
  });

  it('Zalo gửi ảnh tĩnh qua upload/image, chữ đi chung tin', async () => {
    const svc = new ZaloService({} as never, { get: () => '' } as never, {} as never);
    jest.spyOn(svc, 'doc').mockResolvedValue({ accessToken: 'test-token' });
    const calls = jest.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ error: 0, data: { attachment_id: 'png-id' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ error: 0, data: { message_id: 'msg-id' } }) });
    global.fetch = calls;
    await svc.guiTep('user', await anhTinhDeGui(await gifDong()), 'chào');
    expect(calls.mock.calls[0][0]).toBe('https://openapi.zalo.me/v2.0/oa/upload/image');
    expect(((calls.mock.calls[0][1].body as FormData).get('file') as Blob).type).toBe('image/png');
    const body = JSON.parse(calls.mock.calls[1][1].body);
    expect(body.message.text).toBe('chào');
    expect(body.message.attachment.payload.elements).toEqual([{ media_type: 'image', attachment_id: 'png-id' }]);
  });

  it('sticker có mã Zalo thì gửi sticker có sẵn của Zalo; mã bị từ chối thì gửi ảnh tĩnh', async () => {
    const svc = new ZaloService({} as never, { get: () => '' } as never, {} as never);
    jest.spyOn(svc, 'doc').mockResolvedValue({ accessToken: 'test-token' });
    const ok = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ error: 0, data: { message_id: 'm' } }) });
    global.fetch = ok;
    await svc.guiTep('user', { ...(await anhTinhDeGui(await gifDong())), zaloStickerId: 'zs1' }, '');
    expect(ok).toHaveBeenCalledTimes(1);
    expect(JSON.parse(ok.mock.calls[0][1].body).message.attachment.payload.elements).toEqual([{ media_type: 'sticker', attachment_id: 'zs1' }]);
    const loi = jest.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ error: -200, message: 'Send message failed' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ error: 0, data: { attachment_id: 'png-id' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ error: 0, data: { message_id: 'm' } }) });
    global.fetch = loi;
    await svc.guiTep('user', { ...(await anhTinhDeGui(await gifDong())), zaloStickerId: 'sai' }, '');
    expect(loi.mock.calls[1][0]).toBe('https://openapi.zalo.me/v2.0/oa/upload/image');
  });

  it('Zalo từ chối tải ảnh lên thì báo lỗi, không gửi tin', async () => {
    const svc = new ZaloService({} as never, { get: () => '' } as never, {} as never);
    jest.spyOn(svc, 'doc').mockResolvedValue({ accessToken: 'test-token' });
    const calls = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ error: -1, message: 'rejected' }) });
    global.fetch = calls;
    await expect(svc.guiTep('user', await anhTinhDeGui(await gifDong()), '')).rejects.toThrow();
    expect(calls.mock.calls.map((c) => c[0])).toEqual(['https://openapi.zalo.me/v2.0/oa/upload/image']);
  });

  it('Messenger gửi ảnh PNG tĩnh multipart loại image', async () => {
    const svc = new FacebookService({} as never, { get: () => '' } as never, {} as never);
    jest.spyOn(svc, 'doc').mockResolvedValue({ pageAccessToken: 'test-token', appSecret: 'test-secret', pageId: 'page' });
    const calls = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ message_id: 'msg-id' }) });
    global.fetch = calls;
    await svc.guiTep('user', await anhTinhDeGui(await gifDong()), '');
    const body = calls.mock.calls[0][1].body as FormData;
    expect(JSON.parse(body.get('message') as string).attachment.type).toBe('image');
    expect((body.get('filedata') as Blob).type).toBe('image/png');
  });
});
