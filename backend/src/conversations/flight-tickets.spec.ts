import { ConflictException, NotFoundException } from '@nestjs/common';
import { FlightTicketsService } from './flight-tickets.service';

const VE = { id: 'v1', conversationId: 'c1', airline: 'Vietjet Air', pnr: 'ABC123', passengers: [{ name: 'A' }], flights: [{ flightNo: 'VJ1', from: 'SGN', to: 'HAN', departDate: '2027-01-15', departTime: '08:30' }], baggage: null, note: null, sentAt: null as Date | null };

describe('Gửi vé máy bay cho khách', () => {
  const user = { id: 's1' } as never;
  const DON = { id: 'd1', tourName: 'Trung Quốc 5N4Đ', departureDate: new Date('2027-01-15T00:00:00Z'), returnDate: null, source: 'APP' };
  const tao = (ve: object | null = VE, taiKhoan: object | null = null, don: object[] = []) => {
    const flightTicket = { findFirst: jest.fn().mockResolvedValue(ve), update: jest.fn(async ({ data }) => ({ ...VE, ...data })) };
    const deal = { findMany: jest.fn().mockResolvedValue(don) };
    const hoiThoai = { send: jest.fn().mockResolvedValue({ id: 'm1' }) };
    const appAccount = { findFirst: jest.fn().mockResolvedValue(taiKhoan) };
    const appNotification = { create: jest.fn() };
    return { svc: new FlightTicketsService({ flightTicket, deal, appAccount, appNotification } as never, hoiThoai as never), flightTicket, hoiThoai, appNotification };
  };

  it('gửi đúng hội thoại, đánh dấu đã gửi', async () => {
    const { svc, flightTicket, hoiThoai } = tao();
    const kq = await svc.send(user, 'c1', 'v1', {});
    expect(flightTicket.findFirst).toHaveBeenCalledWith({ where: { id: 'v1', conversationId: 'c1' } });
    expect(hoiThoai.send.mock.calls[0][2].text).toMatch(/^THÔNG TIN VÉ MÁY BAY\n/);
    expect(kq.sentAt).toBeInstanceOf(Date);
  });
  it('chốt bản khách thấy trong app và báo trong app; không có tài khoản thì không báo', async () => {
    const a = tao(VE, { id: 'tk1' }, [DON]);
    await a.svc.send(user, 'c1', 'v1', { dealId: 'd1' }, { buffer: Buffer.from('x') });
    expect(a.flightTicket.update.mock.calls[0][0].data).toMatchObject({ dealId: 'd1', sentData: { pnr: 'ABC123' }, sentMessageId: 'm1' });
    expect(a.appNotification.create.mock.calls[0][0].data).toMatchObject({ accountId: 'tk1', refType: 'BOOKING', refId: 'd1' });
    expect(a.appNotification.create.mock.calls[0][0].data.message).not.toContain('ABC123');
    const b = tao();
    const kq = await b.svc.send(user, 'c1', 'v1', {});
    expect(b.flightTicket.update.mock.calls[0][0].data).not.toHaveProperty('sentMessageId');
    expect(b.appNotification.create).not.toHaveBeenCalled();
    expect(kq).not.toHaveProperty('sentData');
  });
  it('khách có đơn thì phải chọn đúng đơn của khách; đơn không ở trong app thì không báo app', async () => {
    const a = tao(VE, { id: 'tk1' }, [DON]);
    await expect(a.svc.send(user, 'c1', 'v1', {})).rejects.toThrow('thuộc tour nào');
    await expect(a.svc.send(user, 'c1', 'v1', { dealId: 'cua-khach-khac' })).rejects.toThrow('không phải của khách');
    expect(a.hoiThoai.send).not.toHaveBeenCalled();
    const b = tao(VE, { id: 'tk1' }, [{ ...DON, source: 'STAFF' }]);
    await b.svc.send(user, 'c1', 'v1', { dealId: 'd1' });
    expect(b.appNotification.create).not.toHaveBeenCalled();
  });
  it('gửi lại thì ghi CẬP NHẬT', async () => {
    const { svc, hoiThoai } = tao({ ...VE, sentAt: new Date() });
    await svc.send(user, 'c1', 'v1', {});
    expect(hoiThoai.send.mock.calls[0][2].text).toContain('(CẬP NHẬT)');
  });
  it('gửi lỗi thì không đánh dấu đã gửi', async () => {
    const { svc, flightTicket, hoiThoai } = tao();
    hoiThoai.send.mockRejectedValue(new ConflictException());
    await expect(svc.send(user, 'c1', 'v1', {})).rejects.toBeInstanceOf(ConflictException);
    expect(flightTicket.update).not.toHaveBeenCalled();
  });
  it('vé của hội thoại khác: 404', async () => {
    const { svc, hoiThoai } = tao(null);
    await expect(svc.send(user, 'c2', 'v1', {})).rejects.toBeInstanceOf(NotFoundException);
    expect(hoiThoai.send).not.toHaveBeenCalled();
  });
});
