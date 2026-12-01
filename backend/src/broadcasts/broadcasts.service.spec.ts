import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { BroadcastsService } from './broadcasts.service';

/** Gửi quảng cáo đồng loạt: database giả, không gửi Zalo / Facebook thật. */
const sale = { id: 'u1', role: 'SALE', fullName: 'Thảo', departmentId: null, scopeIds: [] } as never;
const ID = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;

function tao(convs: { id: string; channel: string; lastCustomerMessageAt: Date | null; name: string }[]) {
  const nguoiNhan = convs.map((c, i) => ({ id: `r${i}`, conversationId: c.id, status: 'PENDING' }));
  const prisma = {
    conversation: {
      findMany: jest.fn().mockResolvedValue(convs.map((c) => ({ id: c.id, channel: c.channel, lastCustomerMessageAt: c.lastCustomerMessageAt, customer: { name: c.name } }))),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => ({ customerId: `k-${where.id}`, channel: convs.find((c) => c.id === where.id)!.channel })),
    },
    broadcast: {
      create: jest.fn().mockResolvedValue({ id: 'b1', total: convs.length }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'b1', text: 'Ưu đãi Tết\nGiảm 2 triệu', createdById: 'u1', createdByName: 'Thảo', imagePath: null, recipients: nguoiNhan }),
      update: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    broadcastRecipient: { update: jest.fn(), groupBy: jest.fn().mockResolvedValue([]) },
    customerIdentity: { findFirst: jest.fn().mockResolvedValue({ externalId: 'zu1' }) },
    message: { create: jest.fn().mockResolvedValue({ id: 'm1' }), count: jest.fn().mockResolvedValue(0) },
    broadcastTemplate: {
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 't1' }),
      update: jest.fn().mockResolvedValue({ id: 't1' }),
      delete: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
  };
  const zalo = { guiTruyenThong: jest.fn().mockResolvedValue({}), taiAnhLen: jest.fn() };
  const tep = { xoaTep: jest.fn(), link: (id: string) => `/files/${id}` };
  const svc = new BroadcastsService(prisma as never, { emit: jest.fn() } as never, tep as never, zalo as never, undefined);
  return { svc, prisma, zalo, tep };
}

const xongNen = () => new Promise((ok) => setTimeout(ok, 1200));

describe('BroadcastsService', () => {
  it('Facebook quá 24 giờ thì từ chối cả lần gửi, chưa tạo gì', async () => {
    const { svc, prisma } = tao([{ id: ID(1), channel: 'FACEBOOK', lastCustomerMessageAt: new Date(Date.now() - 30 * 3600_000), name: 'Lan' }]);
    await expect(svc.tao(sale, { text: 'Ưu đãi', conversationIds: [ID(1)] })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.broadcast.create).not.toHaveBeenCalled();
  });

  it('Zalo gửi tin truyền thông (dòng đầu là tiêu đề), Web thành tin nhân viên; cả hai ghi lại tin trong hội thoại', async () => {
    const { svc, prisma, zalo } = tao([
      { id: ID(1), channel: 'ZALO', lastCustomerMessageAt: null, name: 'Lan' },
      { id: ID(2), channel: 'WEB', lastCustomerMessageAt: null, name: 'Hùng' },
    ]);
    await expect(svc.tao(sale, { text: 'Ưu đãi Tết\nGiảm 2 triệu', conversationIds: [ID(1), ID(2)] })).resolves.toEqual({ id: 'b1', total: 2 });
    await xongNen();
    expect(zalo.guiTruyenThong).toHaveBeenCalledWith('zu1', { tieuDe: 'Ưu đãi Tết', noiDung: 'Giảm 2 triệu', anhId: undefined });
    expect(prisma.message.create).toHaveBeenCalledTimes(2);
    expect(prisma.message.create.mock.calls[0][0].data).toMatchObject({ senderType: 'STAFF', staffLabel: 'Thảo · Quảng cáo' });
    expect(prisma.broadcastRecipient.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'SENT' }) }));
  });

  it('Zalo báo lỗi (hết hạn mức, khách chưa quan tâm OA) thì ghi lỗi riêng khách đó, không ghi tin', async () => {
    const { svc, prisma, zalo } = tao([{ id: ID(1), channel: 'ZALO', lastCustomerMessageAt: null, name: 'Lan' }]);
    zalo.guiTruyenThong.mockRejectedValueOnce(new Error('Zalo báo lỗi -230: user not follow OA'));
    await svc.tao(sale, { text: 'Ưu đãi', conversationIds: [ID(1)] });
    await xongNen();
    expect(prisma.message.create).not.toHaveBeenCalled();
    expect(prisma.broadcastRecipient.update).toHaveBeenCalledWith({ where: { id: 'r0' }, data: { status: 'FAILED', error: 'Zalo báo lỗi -230: user not follow OA' } });
  });

  it('gửi xong luôn tự lưu nội dung thành mẫu; trùng mẫu có sẵn thì chỉ tăng lượt dùng', async () => {
    const { svc, prisma } = tao([{ id: ID(1), channel: 'WEB', lastCustomerMessageAt: null, name: 'Lan' }]);
    await svc.tao(sale, { text: ' Ưu đãi Tết ', conversationIds: [ID(1)] });
    expect(prisma.broadcastTemplate.create.mock.calls[0][0].data).toMatchObject({ text: 'Ưu đãi Tết', createdById: 'u1', useCount: 1 });
    prisma.broadcastTemplate.findFirst.mockResolvedValueOnce({ id: 't9' });
    await svc.tao(sale, { text: 'Ưu đãi Tết', conversationIds: [ID(1)] });
    expect(prisma.broadcastTemplate.update.mock.calls[0][0]).toMatchObject({ where: { id: 't9' }, data: { useCount: { increment: 1 } } });
    expect(prisma.broadcastTemplate.create).toHaveBeenCalledTimes(1);
    await xongNen();
  });

  it('lưu mẫu không cần chọn khách; chỉ người tạo hoặc admin xoá được, ảnh còn dùng thì không xoá file', async () => {
    const { svc, prisma, tep } = tao([]);
    await expect(svc.luuMau(sale, { text: 'Ưu đãi hè' })).resolves.toEqual({ id: 't1' });
    expect(prisma.broadcastTemplate.create.mock.calls[0][0].data).toMatchObject({ text: 'Ưu đãi hè', createdByName: 'Thảo' });
    prisma.broadcastTemplate.findUnique.mockResolvedValue({ createdById: 'u2', imagePath: 'a/1.jpg' });
    await expect(svc.xoaMau(sale, 't1')).rejects.toBeInstanceOf(ForbiddenException);
    prisma.broadcastTemplate.findUnique.mockResolvedValue({ createdById: 'u1', imagePath: 'a/1.jpg' });
    prisma.message.count.mockResolvedValueOnce(3);
    await svc.xoaMau(sale, 't1');
    expect(prisma.broadcastTemplate.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
    expect(tep.xoaTep).not.toHaveBeenCalled();
  });

  it('danh sách khách tải dần 30 người mỗi lần, báo còn nữa; Chọn tất cả chỉ lấy khách gửi được', async () => {
    const { svc, prisma } = tao([]);
    const dong = (i: number) => ({ id: `c${i}`, channel: 'WEB', lastCustomerMessageAt: null, lastMessageAt: new Date(), customer: { id: `k${i}`, name: `Khách ${i}`, phone: null, avatarUrl: null } });
    prisma.conversation.findMany = jest.fn().mockResolvedValue(Array.from({ length: 30 }, (_, i) => dong(i)));
    (prisma.conversation as Record<string, unknown>).count = jest.fn().mockResolvedValueOnce(75).mockResolvedValueOnce(70);
    const r = await svc.khachNhan(sale, {});
    expect(prisma.conversation.findMany.mock.calls[0][0]).toMatchObject({ skip: 0, take: 30 });
    expect(r).toMatchObject({ total: 75, sendable: 70, hasMore: true });
    expect(r.items).toHaveLength(30);

    (prisma.conversation as Record<string, unknown>).count = jest.fn().mockResolvedValueOnce(75).mockResolvedValueOnce(70);
    prisma.conversation.findMany = jest.fn().mockResolvedValue([]);
    await svc.khachNhan(sale, { sendable: '1', take: 500 });
    const where = prisma.conversation.findMany.mock.calls[0][0].where;
    expect(JSON.stringify(where)).toContain('FACEBOOK');
  });
});
