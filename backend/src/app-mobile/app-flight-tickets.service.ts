import { Injectable } from '@nestjs/common';
import { HANG_BAY, type VeMayBay } from '../common/ve-may-bay';
import { PrismaService } from '../prisma/prisma.service';
import { AttachmentsService, HAN_LINK_KHACH_GIAY } from '../storage/attachments.service';

/** Vé máy bay trong chi tiết đơn của app (2026-12-31): chỉ vé sale đã bấm gửi cho đúng đơn đó. */
@Injectable()
export class AppFlightTicketsService {
  constructor(private prisma: PrismaService, private tep: AttachmentsService) {}

  /** Số vé đã gửi của từng đơn, để màn Lịch sử báo "Đã có vé". Không trả mã đặt chỗ ở danh sách. */
  async demTheoDon(customerId: string, dealIds: string[]) {
    if (!dealIds.length) return new Map<string, number>();
    const ds = await this.prisma.flightTicket.groupBy({
      by: ['dealId'], _count: { _all: true },
      where: { dealId: { in: dealIds }, sentAt: { not: null }, conversation: { customerId, isAvailable: true } },
    });
    return new Map(ds.map((d) => [d.dealId as string, d._count._all]));
  }

  async cuaDon(customerId: string, dealId: string) {
    const ds = await this.prisma.flightTicket.findMany({
      where: { dealId, sentAt: { not: null }, conversation: { customerId, isAvailable: true } },
      orderBy: { createdAt: 'asc' }, take: 50,
      select: { id: true, sentAt: true, sentData: true, sentMessageId: true },
    });
    // Tin mang file đã bị thu hồi thì không đưa link nữa.
    const ma = ds.flatMap((v) => (v.sentMessageId ? [v.sentMessageId] : []));
    const tin = ma.length ? await this.prisma.message.findMany({ where: { id: { in: ma }, isAvailable: true, attachmentPath: { not: null } }, select: { id: true, attachmentPath: true, attachmentType: true, attachmentName: true, attachmentSize: true } }) : [];
    return ds.filter((v) => v.sentData).map((v) => {
      const ve = v.sentData as unknown as VeMayBay;
      const m = tin.find((x) => x.id === v.sentMessageId);
      return { id: v.id, sentAt: v.sentAt, ...ve, airlineUrl: HANG_BAY[ve.airline] ?? null, file: m ? this.tep.dinhKem(m, HAN_LINK_KHACH_GIAY) : null };
    });
  }
}
