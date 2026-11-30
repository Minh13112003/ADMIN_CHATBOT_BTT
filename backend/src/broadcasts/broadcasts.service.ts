import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import sharp from 'sharp';
import { AuthUser } from '../auth/auth.decorators';
import { loiNoiDung, lyDoKhongGui, tachTinTruyenThong, type KenhGui } from '../common/broadcast';
import { khoaTimKiem } from '../common/text';
import { locHoiThoai, phamViPhong } from '../common/scope';
import { FacebookService } from '../channels/facebook.service';
import { ZaloService } from '../channels/zalo.service';
import { Channel, Prisma, Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AttachmentsService, type TepChuanBi } from '../storage/attachments.service';

/** Giãn cách giữa 2 khách, tránh bị Zalo / Facebook coi là spam và không làm nghẽn máy chủ. */
const GIAN_CACH_MS = 300;
const ZALO_ANH_TOI_DA = 1024 * 1024;

/**
 * Gửi quảng cáo đồng loạt (2026-11-30). Chạy nền ngay trong tiến trình backend, từng khách một; kết quả từng khách lưu ở
 * `broadcast_recipients`. Máy chủ khởi động lại giữa chừng thì các khách chưa gửi được đánh dấu lỗi (không tự gửi lại để tránh gửi trùng).
 */
@Injectable()
export class BroadcastsService implements OnModuleInit {
  private log = new Logger('Broadcasts');
  constructor(private prisma: PrismaService, private realtime: RealtimeGateway, private tep: AttachmentsService, private zalo: ZaloService, private fb?: FacebookService) {}

  async onModuleInit() {
    try {
      const dang = await this.prisma.broadcast.findMany({ where: { status: 'RUNNING' }, select: { id: true } });
      for (const b of dang) {
        await this.prisma.broadcastRecipient.updateMany({ where: { broadcastId: b.id, status: 'PENDING' }, data: { status: 'FAILED', error: 'Máy chủ khởi động lại khi đang gửi, chưa gửi tới khách này' } });
        await this.demLai(b.id, true);
      }
    } catch (e) {
      this.log.warn(`Không dọn được lần gửi dở: ${(e as Error).message}`);
    }
  }

  private pham(user: AuthUser): Prisma.ConversationWhereInput {
    return user.role === Role.DEPT_ADMIN ? locHoiThoai(phamViPhong(user)) : {};
  }

  /** Danh sách khách để chọn: mọi hội thoại còn hiện (trong phạm vi phòng với admin phòng), khách nhắn gần nhất lên đầu. */
  async khachNhan(user: AuthUser, q: { channel?: Channel; search?: string }) {
    const tu = khoaTimKiem(q.search ?? '');
    const rows = await this.prisma.conversation.findMany({
      where: {
        ...this.pham(user),
        isAvailable: true,
        ...(q.channel ? { channel: q.channel } : {}),
        ...(tu.length ? { customer: { AND: tu.map((t) => ({ searchText: { contains: t } })) } } : {}),
      },
      orderBy: [{ lastCustomerMessageAt: { sort: 'desc', nulls: 'last' } }, { lastMessageAt: 'desc' }],
      take: 1000,
      select: { id: true, channel: true, lastCustomerMessageAt: true, lastMessageAt: true, customer: { select: { id: true, name: true, phone: true, avatarUrl: true } } },
    });
    const bayGio = new Date();
    return rows.map((c) => ({ ...c, blockedReason: lyDoKhongGui(c.channel as KenhGui, c.lastCustomerMessageAt, bayGio) }));
  }

  async tao(user: AuthUser, dto: { text: string; conversationIds: string[] }, file?: { buffer: Buffer; originalname?: string }) {
    const ids = [...new Set(dto.conversationIds)];
    const loi = loiNoiDung(dto.text ?? '', !!file, ids.length);
    if (loi) throw new BadRequestException(loi);
    const anh: TepChuanBi | null = file ? await this.tep.chuanBi(file) : null;
    if (anh && !anh.anh) throw new BadRequestException('Chỉ gửi kèm được ảnh (JPG, PNG, WebP)');
    const convs = await this.prisma.conversation.findMany({
      where: { id: { in: ids }, isAvailable: true, ...this.pham(user) },
      select: { id: true, channel: true, lastCustomerMessageAt: true, customer: { select: { name: true } } },
    });
    if (convs.length !== ids.length) throw new BadRequestException('Có khách không còn trong danh sách, bạn tải lại trang rồi chọn lại');
    const bayGio = new Date();
    const chan = convs.find((c) => lyDoKhongGui(c.channel as KenhGui, c.lastCustomerMessageAt, bayGio));
    if (chan) throw new BadRequestException(`Không gửi được cho ${chan.customer.name}: ${lyDoKhongGui(chan.channel as KenhGui, chan.lastCustomerMessageAt, bayGio)}`);
    const luu = anh ? await this.tep.luuDaChuanBi(anh) : null;
    const b = await this.prisma.broadcast.create({
      data: {
        createdById: user.id,
        createdByName: user.fullName,
        text: dto.text.trim(),
        total: convs.length,
        ...(luu ? { imagePath: luu.path, imageType: luu.type, imageName: luu.name, imageSize: luu.size } : {}),
        recipients: { create: convs.map((c) => ({ conversationId: c.id, customerName: c.customer.name, channel: c.channel })) },
      },
      select: { id: true, total: true },
    });
    // Không chờ: trả ngay cho giao diện, gửi chạy nền.
    void this.xuLy(b.id, anh).catch((e: Error) => this.log.error(`Lần gửi ${b.id} dừng vì lỗi: ${e.message}`));
    return { id: b.id, total: b.total };
  }

  /** Ảnh cho Zalo: JPG tối đa 1 MB. */
  private async anhChoZalo(anh: TepChuanBi): Promise<Buffer> {
    for (const [canh, chatLuong] of [[1600, 82], [1280, 72], [1024, 65], [800, 60]] as const) {
      const ra = await sharp(anh.data).resize({ width: canh, height: canh, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: chatLuong }).toBuffer();
      if (ra.length <= ZALO_ANH_TOI_DA) return ra;
    }
    throw new BadRequestException('Ảnh quá lớn để gửi qua Zalo (tối đa 1 MB)');
  }

  private async xuLy(id: string, anh: TepChuanBi | null) {
    const b = await this.prisma.broadcast.findUniqueOrThrow({ where: { id }, include: { recipients: { where: { status: 'PENDING' } } } });
    let anhZalo: { id: string | null; loi: string | null } | null = null;
    for (const r of b.recipients) {
      try {
        const conv = await this.prisma.conversation.findUnique({ where: { id: r.conversationId }, select: { customerId: true, channel: true } });
        if (!conv) throw new Error('Hội thoại không còn');
        if (conv.channel === 'ZALO') {
          if (anh && !anhZalo) {
            try {
              anhZalo = { id: await this.zalo.taiAnhLen(await this.anhChoZalo(anh), 'quang-cao.jpg', 'image/jpeg'), loi: null };
            } catch (e) {
              anhZalo = { id: null, loi: (e as Error).message };
            }
          }
          if (anhZalo?.loi) throw new Error(`Không tải được ảnh lên Zalo: ${anhZalo.loi}`);
          const dt = await this.prisma.customerIdentity.findFirst({ where: { customerId: conv.customerId, channel: 'ZALO' }, select: { externalId: true } });
          if (!dt) throw new Error('Không tìm thấy tài khoản Zalo của khách');
          await this.zalo.guiTruyenThong(dt.externalId, { ...tachTinTruyenThong(b.text), anhId: anhZalo?.id });
        } else if (conv.channel === 'FACEBOOK') {
          if (!this.fb) throw new Error('Máy chủ chưa bật kênh Facebook');
          const dt = await this.prisma.customerIdentity.findFirst({ where: { customerId: conv.customerId, channel: 'FACEBOOK' }, select: { externalId: true } });
          if (!dt) throw new Error('Không tìm thấy tài khoản Messenger của khách');
          if (anh) await this.fb.guiTep(dt.externalId, anh, b.text);
          else await this.fb.guiTin(dt.externalId, b.text);
        }
        // Web / App: tin nhân viên, khung chat của khách tự lấy về (như tin nhân viên trả lời thường). Không đổi người phụ trách,
        // không chuyển hội thoại sang chế độ nhân viên, không đẩy hội thoại lên đầu hộp thư.
        const m = await this.prisma.message.create({
          data: {
            conversationId: r.conversationId,
            senderType: 'STAFF',
            staffId: b.createdById,
            staffLabel: `${b.createdByName} · Quảng cáo`,
            text: b.text,
            ...(b.imagePath ? { attachmentPath: b.imagePath, attachmentType: b.imageType, attachmentName: b.imageName, attachmentSize: b.imageSize } : {}),
          },
          select: { id: true },
        });
        await this.prisma.broadcastRecipient.update({ where: { id: r.id }, data: { status: 'SENT', messageId: m.id, sentAt: new Date() } });
        this.realtime.emit('message:new', { conversationId: r.conversationId });
      } catch (e) {
        await this.prisma.broadcastRecipient.update({ where: { id: r.id }, data: { status: 'FAILED', error: (e as Error).message.slice(0, 500) } });
      }
      await this.demLai(id, false);
      await new Promise((ok) => setTimeout(ok, GIAN_CACH_MS));
    }
    await this.demLai(id, true);
    this.log.log(`Gửi quảng cáo ${id} xong`);
  }

  private async demLai(id: string, xong: boolean) {
    const dem = await this.prisma.broadcastRecipient.groupBy({ by: ['status'], where: { broadcastId: id }, _count: { _all: true } });
    const so = (s: string) => dem.find((d) => d.status === s)?._count._all ?? 0;
    await this.prisma.broadcast.update({ where: { id }, data: { sent: so('SENT'), failed: so('FAILED'), ...(xong ? { status: 'DONE', finishedAt: new Date() } : {}) } });
  }

  /** Các lần gửi gần đây (mọi người thấy, để không gửi trùng cho khách). */
  async danhSach() {
    return this.prisma.broadcast.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, createdByName: true, text: true, imageName: true, status: true, total: true, sent: true, failed: true, createdAt: true, finishedAt: true },
    });
  }

  async chiTiet(id: string) {
    const b = await this.prisma.broadcast.findUnique({
      where: { id },
      select: {
        id: true, createdByName: true, text: true, imageName: true, status: true, total: true, sent: true, failed: true, createdAt: true, finishedAt: true,
        recipients: { orderBy: [{ status: 'asc' }, { customerName: 'asc' }], select: { id: true, conversationId: true, customerName: true, channel: true, status: true, error: true, sentAt: true } },
      },
    });
    if (!b) throw new NotFoundException('Không tìm thấy lần gửi này');
    return b;
  }
}
