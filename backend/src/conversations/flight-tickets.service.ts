import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.decorators';
import { chuanHoaVe, goiYDon, khopNgayDon, loiVe, noiDungVe, type VeMayBay } from '../common/ve-may-bay';
import type { FlightTicket, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationsService } from './conversations.service';

/** Vé máy bay của một khách: gửi đi như một tin nhân viên trong hội thoại, đồng thời hiện trong đúng đơn tour sale chọn ở app (chủ dự án chốt 2026-12-31). */
@Injectable()
export class FlightTicketsService {
  constructor(private prisma: PrismaService, private hoiThoai: ConversationsService) {}

  async list(conversationId: string) {
    const [ds, deals] = await Promise.all([
      this.prisma.flightTicket.findMany({ where: { conversationId }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.donCuaKhach(conversationId),
    ]);
    return {
      deals,
      items: ds.map((v) => {
        const ve = v as unknown as VeMayBay;
        return { ...this.ra(v), suggestedDealId: goiYDon(ve, deals), mismatchDealIds: deals.filter((d) => khopNgayDon(ve, d) === false).map((d) => d.id) };
      }),
    };
  }

  /** Đơn còn hiệu lực của khách, ở mọi kênh chat. Chỉ đơn nguồn APP hiện trong app. */
  private async donCuaKhach(conversationId: string) {
    const ds = await this.prisma.deal.findMany({
      where: { customer: { conversations: { some: { id: conversationId } } }, status: { not: 'CANCELLED' }, voidedAt: null },
      orderBy: { createdAt: 'desc' }, take: 50,
      select: { id: true, tourName: true, departureDate: true, returnDate: true, source: true },
    });
    const ngay = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
    return ds.map(({ source, ...d }) => ({ ...d, departureDate: ngay(d.departureDate), returnDate: ngay(d.returnDate), inApp: source === 'APP' }));
  }

  async create(user: AuthUser, conversationId: string, dto: VeMayBay) {
    const co = await this.prisma.conversation.count({ where: { id: conversationId, isAvailable: true } });
    if (!co) throw new NotFoundException('Không tìm thấy hội thoại');
    return this.ra(await this.prisma.flightTicket.create({ data: { ...this.kiemTra(dto), conversationId, createdById: user.id } }));
  }

  async update(conversationId: string, id: string, dto: VeMayBay) {
    await this.lay(conversationId, id);
    return this.ra(await this.prisma.flightTicket.update({ where: { id }, data: this.kiemTra(dto) }));
  }

  async remove(conversationId: string, id: string) {
    const v = await this.lay(conversationId, id);
    await this.prisma.flightTicket.delete({ where: { id } });
    return { id, pnr: v.pnr };
  }

  /** Gửi cho khách, kèm vé điện tử (PDF hoặc ảnh) nếu có. Kênh từ chối thì lỗi ở `send`, vé không bị đánh dấu đã gửi. */
  async send(user: AuthUser, conversationId: string, id: string, { confirm, dealId }: { confirm?: boolean; dealId?: string }, file?: { buffer: Buffer; originalname?: string }) {
    const v = await this.lay(conversationId, id);
    const deals = await this.donCuaKhach(conversationId);
    const don = deals.find((d) => d.id === dealId);
    if (dealId && !don) throw new BadRequestException('Đơn tour này không còn hiệu lực hoặc không phải của khách. Bạn mở lại hộp rồi chọn đơn khác nhé');
    if (!don && deals.length) throw new BadRequestException('Bạn chọn vé này thuộc tour nào trước khi gửi nhé');
    const tin = await this.hoiThoai.send(user, conversationId, { text: this.ra(v).preview, confirm }, file);
    const { airline, pnr, passengers, flights, baggage, note } = v;
    const daGui = await this.prisma.flightTicket.update({
      where: { id },
      // Gửi lại không kèm file thì giữ file của lần trước.
      data: { dealId: don?.id ?? null, sentAt: new Date(), sentData: { airline, pnr, passengers, flights, baggage, note } as Prisma.InputJsonValue, ...(file ? { sentMessageId: tin.id } : {}) },
    });
    if (!don?.inApp) return this.ra(daGui);
    const tk = await this.prisma.appAccount.findFirst({ where: { customer: { conversations: { some: { id: conversationId } } } }, select: { id: true } });
    if (tk) {
      const nhan = `${airline}, chuyến ${(flights as unknown as VeMayBay['flights']).map((f) => f.flightNo).join(', ')}`;
      await this.prisma.appNotification.create({
        data: { accountId: tk.id, title: v.sentAt ? 'Vé máy bay được cập nhật' : 'Bạn có vé máy bay mới', message: `${nhan}. Mở đơn tour ${don.tourName} để xem giờ bay và mã đặt chỗ.`, type: 'FLIGHT_TICKET', refType: 'BOOKING', refId: don.id },
      });
    }
    return this.ra(daGui);
  }

  private kiemTra(dto: VeMayBay) {
    const v = chuanHoaVe(dto);
    const loi = loiVe(v);
    if (loi) throw new BadRequestException(loi);
    return { ...v, passengers: v.passengers as unknown as Prisma.InputJsonValue, flights: v.flights as unknown as Prisma.InputJsonValue };
  }

  /** Phải đúng hội thoại trong đường dẫn: phạm vi phòng ban chỉ kiểm tra theo hội thoại. */
  private async lay(conversationId: string, id: string) {
    const v = await this.prisma.flightTicket.findFirst({ where: { id, conversationId } });
    if (!v) throw new NotFoundException('Không tìm thấy vé này');
    return v;
  }

  private ra({ sentData: _, ...v }: FlightTicket) {
    return { ...v, preview: noiDungVe(v as unknown as VeMayBay, !!v.sentAt) };
  }
}
