import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { AttachmentsService } from '../storage/attachments.service';
import { FacebookPageService } from './facebook-page.service';
import { GioiHanFbError } from './facebook.service';

describe('FacebookPageService số liệu', () => {
  const tao = (goi: jest.Mock) => new FacebookPageService({ doc: async () => ({ pageId: '1' }), goi } as never, new AttachmentsService({} as never, {} as never));
  const dong = (name: string, value: number) => ({ name, values: [{ value }] });

  it('đọc số liệu Trang, tổng theo dõi hỏi riêng theo ngày', async () => {
    const goi = jest.fn(async (_d: string, o: any) => ({ data: o.query.period === 'day' ? [dong('page_follows', 500)] : [dong('page_media_view', 70)] }));
    expect(await tao(goi).soLieuTrang('week')).toMatchObject({ luotXem: 70, nguoiXem: null, theoDoi: 500 });
    expect(goi).toHaveBeenCalledTimes(2);
  });
  it('một chỉ số bị Meta bỏ thì vẫn giữ các chỉ số khác', async () => {
    const goi = jest.fn(async (_d: string, o: any) => {
      if (o.query.metric.includes('post_clicks')) throw new BadRequestException('Facebook báo lỗi 100: The value must be a valid insights metric');
      return { data: [dong(o.query.metric, 4)] };
    });
    expect(await tao(goi).soLieuBai('1_2')).toEqual({ luotXem: 4, nguoiXem: 4, luotBam: null, camXuc: 4 });
  });
  it('thiếu quyền hoặc hết hạn mức thì báo ngay, không hỏi lại', async () => {
    for (const loi of [new BadRequestException('Ứng dụng chưa có đủ quyền: read_insights'), new GioiHanFbError('hết hạn mức', 5)]) {
      const goi = jest.fn().mockRejectedValue(loi);
      await expect(tao(goi).soLieuBai('1_2')).rejects.toBe(loi);
      expect(goi).toHaveBeenCalledTimes(1);
    }
  });
});

describe('FacebookPageService đăng bài', () => {
  const tao = (goi: jest.Mock) => new FacebookPageService({ doc: async () => ({ pageId: '1' }), goi } as never, new AttachmentsService({} as never, {} as never));

  it('đăng chữ kèm link, và hẹn giờ', async () => {
    const goi = jest.fn().mockResolvedValue({});
    await tao(goi).dang({ message: ' Chào ', link: 'https://a.vn' });
    expect(goi).toHaveBeenLastCalledWith('/1/feed', { method: 'POST', json: { message: 'Chào', link: 'https://a.vn' } });
    await tao(goi).dang({ message: 'Hẹn', scheduledAt: new Date(Date.now() + 3600_000).toISOString() });
    expect(goi.mock.calls[1][1].json).toMatchObject({ published: false, scheduled_publish_time: expect.any(Number) });
  });
  it('ảnh WebP đổi sang JPEG, chữ vào caption', async () => {
    const goi = jest.fn().mockResolvedValue({});
    const buffer = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#d0021b' } }).webp().toBuffer();
    await tao(goi).dang({ message: 'Tour' }, { buffer, originalname: 'a.webp' });
    const [duong, { form }] = goi.mock.calls[0];
    expect(duong).toBe('/1/photos');
    expect(form.get('caption')).toBe('Tour');
    expect(form.get('source').type).toBe('image/jpeg');
  });
  it('bài trống, hoặc vừa ảnh vừa link thì từ chối, không gọi Meta', async () => {
    const goi = jest.fn();
    await expect(tao(goi).dang({ message: '  ' })).rejects.toThrow('trống');
    await expect(tao(goi).dang({ link: 'https://a.vn' }, { buffer: Buffer.from('x') })).rejects.toThrow('không kèm cả hai');
    await expect(tao(goi).suaBai('me', 'x')).rejects.toThrow('không hợp lệ');
    expect(goi).not.toHaveBeenCalled();
  });
});
