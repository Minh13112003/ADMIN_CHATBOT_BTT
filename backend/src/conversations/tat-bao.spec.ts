import { BadRequestException, ConflictException } from '@nestjs/common';
import { loiLyDo, moTaLyDo } from '../common/tat-bao';
import { ConversationsService } from './conversations.service';

describe('Tắt báo cần nhân viên', () => {
  const sale = { id: 's1', role: 'SALE', fullName: 'Sale A', departmentId: null, scopeIds: [] } as never;
  const LUC = '2026-12-31T02:00:00.000Z';
  const tao = (c: object = {}, count = 1) => {
    const prisma = { conversation: { updateMany: jest.fn().mockResolvedValue({ count }) }, message: { create: jest.fn() } };
    const svc = new ConversationsService(prisma as never, {} as never, { emit: jest.fn() } as never, {} as never, {} as never, {} as never);
    const capNhat = jest.fn().mockResolvedValue({ id: 'c1' });
    Object.assign(svc, { lay: jest.fn().mockResolvedValue({ id: 'c1', status: 'CONTACT', tags: ['Tour Tết'], contactRequestedAt: new Date(LUC), ...c }), capNhat });
    return { svc, prisma, capNhat };
  };

  it('quảng cáo: thành Đã xem, gắn nhãn, bỏ khỏi số Liên hệ, ghi ai tắt', async () => {
    const { svc, prisma, capNhat } = tao();
    await svc.tatBao(sale, 'c1', { reason: 'QUANG_CAO', requestedAt: LUC });
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'c1', status: 'CONTACT', contactRequestedAt: new Date(LUC) },
      data: { status: 'READ', contactRequestedAt: null, tags: ['Tour Tết', 'Quảng cáo'] },
    });
    expect(capNhat).toHaveBeenCalledWith(sale, 'c1', {}, 'Sale A tắt báo cần nhân viên. Lý do: Quảng cáo, chào bán dịch vụ');
  });
  it('đã liên hệ kênh khác: vẫn tính là một lần Liên hệ, không đụng nhãn', async () => {
    const { svc, prisma } = tao();
    await svc.tatBao(sale, 'c1', { reason: 'DA_LIEN_HE', note: 'gọi lúc 9h' });
    expect(prisma.conversation.updateMany.mock.calls[0][0].data).toEqual({ status: 'READ' });
  });
  it('lý do khác mà không ghi rõ: 400', async () => {
    const { svc, prisma } = tao();
    await expect(svc.tatBao(sale, 'c1', { reason: 'KHAC', note: '  ' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.conversation.updateMany).not.toHaveBeenCalled();
  });
  it('khách vừa nhắn đòi gặp lại lúc hộp đang mở: 409, không tắt mất lần báo mới', async () => {
    const { svc, prisma } = tao({ contactRequestedAt: new Date('2026-12-31T02:05:00.000Z') });
    await expect(svc.tatBao(sale, 'c1', { reason: 'NHAN_SAI', requestedAt: LUC })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.conversation.updateMany).not.toHaveBeenCalled();
    await expect(tao({}, 0).svc.tatBao(sale, 'c1', { reason: 'NHAN_SAI' })).rejects.toBeInstanceOf(ConflictException);
  });
  it('không còn báo: 409', async () => {
    await expect(tao({ status: 'PENDING' }).svc.tatBao(sale, 'c1', { reason: 'NHAN_SAI' })).rejects.toBeInstanceOf(ConflictException);
  });
  it('câu mô tả', () => {
    expect(loiLyDo('KHAC', 'a')).toBeNull();
    expect(moTaLyDo('KHAC', 'Khách là nhân viên cũ')).toBe('Khách là nhân viên cũ');
    expect(moTaLyDo('TRUNG', 'xem kênh Zalo')).toBe('Trùng với hội thoại khác của khách (xem kênh Zalo)');
  });
});
