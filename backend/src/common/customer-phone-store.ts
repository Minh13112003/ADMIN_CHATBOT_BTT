import { Logger } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { RealtimeGateway } from '../realtime/realtime.gateway';
import { phoneFromCustomerText } from './customer-phone';

const log = new Logger('CustomerPhone');

/** Chỉ điền hồ sơ trống; unique phone ngăn hai khách cùng giữ một số. Không gộp hoặc thay số đã lưu. */
export async function saveCustomerPhone(prisma: PrismaService, realtime: RealtimeGateway, customerId: string, text: string): Promise<boolean> {
  const phone = phoneFromCustomerText(text);
  if (!phone) return false;
  try {
    const result = await prisma.customer.updateMany({
      where: { id: customerId, phone: null },
      data: { phone, phoneVerified: false },
    });
    if (!result.count) return false;
    const conversations = await prisma.conversation.findMany({ where: { customerId }, select: { id: true } });
    for (const conversation of conversations) realtime.emit('conversation:update', { id: conversation.id });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code !== 'P2002') log.warn('Không cập nhật được số điện thoại từ tin khách');
    return false;
  }
}

/** Tin được nhập từ lịch sử kênh, chỉ xét tin người gửi là khách. */
export async function savePhoneFromImportedMessages(prisma: PrismaService, realtime: RealtimeGateway, conversationId: string, messages: { senderType: string; text: string }[]) {
  const text = messages.filter(m => m.senderType === 'CUSTOMER').map(m => m.text).filter(t => phoneFromCustomerText(t)).join('\n');
  if (!phoneFromCustomerText(text)) return;
  try {
    const conversation = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { customerId: true } });
    if (conversation) await saveCustomerPhone(prisma, realtime, conversation.customerId, text);
  } catch { log.warn('Không kiểm tra được số điện thoại trong tin nhập từ kênh'); }
}
