import { phoneFromCustomerText } from './customer-phone';
import { saveCustomerPhone, savePhoneFromImportedMessages } from './customer-phone-store';

describe('Customer phone in chat', () => {
  it.each([
    ['Số điện thoại của tôi: 0901234567', '0901234567'],
    ['Em gọi qua +84 912 345 678 nhé', '0912345678'],
    ['SĐT 091.234.5678', '0912345678'],
    ['090 123 4567', '0901234567'],
    ['Tôi ở Pháp, số +33 612383079 nhé', '+33 612383079'],
    ['WhatsApp +33612383079', '+33 612383079'],
    ['+65 91234567', '+65 91234567'],
    ['+1 2025550123', '+1 2025550123'],
    ['+82 1012345678', '+82 1012345678'],
    ['số 84901234567', '0901234567'],
    ['0901234567 nhé, 0901234567', '0901234567'],
  ])('recognizes %s', (text, phone) => expect(phoneFromCustomerText(text)).toBe(phone));
  it.each(['CCCD 090123456789', 'STK 0901234567', 'Mã tour: 0901234567', '0901234567 đồng', 'Tour A06.FIT.0901234567', 'https://example.org/0901234567', '0901234567 hoặc 0912345678', '19006668', '+999 123456789', '+33 123', '09012345678'])('ignores %s', text => expect(phoneFromCustomerText(text)).toBeNull());
  it('fills only a blank phone, as unverified, and refreshes the conversation', async () => {
    const prisma = { customer: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) }, conversation: { findMany: jest.fn().mockResolvedValue([{ id: 'conv' }]) } };
    const realtime = { emit: jest.fn() };
    expect(await saveCustomerPhone(prisma as never, realtime as never, 'customer', '0901234567')).toBe(true);
    expect(prisma.customer.updateMany).toHaveBeenCalledWith({ where: { id: 'customer', phone: null }, data: { phone: '0901234567', phoneVerified: false } });
    expect(realtime.emit).toHaveBeenCalledWith('conversation:update', { id: 'conv' });
  });
  it('leaves phone unchanged on duplicate and ignores staff imports', async () => {
    const prisma = { customer: { updateMany: jest.fn().mockRejectedValue({ code: 'P2002' }) } };
    expect(await saveCustomerPhone(prisma as never, {} as never, 'customer', '0901234567')).toBe(false);
    await savePhoneFromImportedMessages(prisma as never, {} as never, 'conv', [{ senderType: 'STAFF', text: '0912345678' }]);
    expect(prisma.customer.updateMany).toHaveBeenCalledTimes(1);
  });
});
