import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InternalRole, Prisma, Role } from '../generated/prisma/client';
import { AuthUser } from '../auth/auth.decorators';
import { linkAnhNhanVien } from '../auth/profile.controller';
import { tomTatDinhKem } from '../common/attachments';
import { bieuCamSau, laBieuCam, type BieuCam } from '../common/reactions';
import {
  canBao,
  chuanHoaEmail,
  chuanHoaTenNhom,
  khoaChat1v1,
  khopTimKiem,
  loiRoiNhom,
  loiSoNguoiNhom,
  loiSuaTinNoiBo,
  quanLyDuoc,
  SO_NGUOI_NHOM_TOI_DA,
  tenNhomMacDinh,
  timNhacTen,
  xoaThanhVienDuoc,
} from '../common/noi-bo';
import { tomTat } from '../common/text';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AttachmentsService } from '../storage/attachments.service';

type Tx = Prisma.TransactionClient;

const NGUOI = { id: true, fullName: true, email: true, position: true, avatarPath: true, isActive: true, role: true } as const;
type NguoiRow = { id: string; fullName: string; email: string; position: string | null; avatarPath: string | null; isActive: boolean; role: Role };

const TIN = {
  id: true,
  chatId: true,
  senderId: true,
  text: true,
  replyToId: true,
  mentions: true,
  attachmentPath: true,
  attachmentType: true,
  attachmentName: true,
  attachmentSize: true,
  editedAt: true,
  recalledAt: true,
  pinnedAt: true,
  createdAt: true,
  sender: { select: { fullName: true } },
  replyTo: { select: { id: true, text: true, recalledAt: true, attachmentName: true, sender: { select: { fullName: true } } } },
  reactions: { select: { userId: true, emoji: true, user: { select: { fullName: true } } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.InternalMessageSelect;
type TinRow = Prisma.InternalMessageGetPayload<{ select: typeof TIN }>;

const nguoiRa = (u: NguoiRow) => ({ id: u.id, fullName: u.fullName, email: u.email, position: u.position, avatarUrl: linkAnhNhanVien(u.id, u.avatarPath), isActive: u.isActive });

/** Chat nội bộ giữa nhân viên. Quy tắc ở common/noi-bo.ts. Tin nội bộ không bao giờ ra phía khách. */
@Injectable()
export class NoiBoService {
  constructor(private prisma: PrismaService, private rt: RealtimeGateway, private tep: AttachmentsService) {}

  // ===== Đọc =====

  /** Tìm đồng nghiệp bằng ĐÚNG Gmail. Gõ thiếu không ra ai, để không dò được danh sách Gmail công ty. */
  async timNguoi(me: AuthUser, raw: string) {
    const email = chuanHoaEmail(raw);
    if (!email) return null;
    const u = await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, isActive: true, role: { not: Role.DIGITAL } }, select: NGUOI });
    if (!u || u.id === me.id) return null;
    const chat = await this.prisma.internalChat.findUnique({ where: { directKey: khoaChat1v1(me.id, u.id) }, select: { id: true } });
    return { ...nguoiRa(u), chatId: chat?.id ?? null };
  }

  /** Người đã từng chung hội thoại với mình (để chọn khi tạo nhóm / thêm thành viên). */
  async danhBa(me: AuthUser) {
    const rows = await this.prisma.internalChatMember.findMany({
      where: { userId: { not: me.id }, user: { isActive: true }, chat: { dissolvedAt: null, members: { some: { userId: me.id } } } },
      select: { user: { select: NGUOI } },
      distinct: ['userId'],
    });
    return rows.map((r) => nguoiRa(r.user)).sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }

  async danhSach(me: AuthUser, q?: string) {
    const rows = await this.prisma.internalChatMember.findMany({
      where: { userId: me.id, chat: { dissolvedAt: null, OR: [{ isGroup: true }, { lastMessageAt: { not: null } }] } },
      select: {
        muted: true,
        chat: {
          select: {
            id: true,
            isGroup: true,
            name: true,
            avatarPath: true,
            lastMessageAt: true,
            createdAt: true,
            members: { select: { user: { select: NGUOI } }, orderBy: { joinedAt: 'asc' } },
            messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { senderId: true, text: true, recalledAt: true, attachmentType: true, attachmentName: true, sender: { select: { fullName: true } } } },
          },
        },
      },
    });
    const dem = await this.prisma.$queryRaw<{ id: string; unread: number; mention: number }[]>`
      SELECT m."chatId" AS id, count(*)::int AS unread,
             count(*) FILTER (WHERE m.mentions && ARRAY[${me.id}, 'all']::text[])::int AS mention
      FROM internal_messages m
      JOIN internal_chat_members cm ON cm."chatId" = m."chatId" AND cm."userId" = ${me.id}
      WHERE m."createdAt" > COALESCE(cm."lastReadAt", cm."joinedAt")
        AND m."senderId" IS NOT NULL AND m."senderId" <> ${me.id} AND m."recalledAt" IS NULL
      GROUP BY m."chatId"`;
    const demMap = new Map(dem.map((d) => [d.id, d]));
    const items = rows.map(({ muted, chat }) => {
      const users = chat.members.map((m) => m.user);
      const other = chat.isGroup ? null : (users.find((u) => u.id !== me.id) ?? null);
      const ten = this.tenHienThi(chat, users, me.id);
      const tin = chat.messages[0];
      const d = demMap.get(chat.id);
      return {
        id: chat.id,
        isGroup: chat.isGroup,
        name: ten,
        avatarUrl: chat.isGroup ? (chat.avatarPath ? this.linkAnhNhom(chat.id, chat.avatarPath) : null) : other ? linkAnhNhanVien(other.id, other.avatarPath) : null,
        other: other ? nguoiRa(other) : null,
        memberCount: users.length,
        muted,
        unread: d?.unread ?? 0,
        mentioned: (d?.mention ?? 0) > 0,
        lastMessage: tin
          ? {
              senderId: tin.senderId,
              senderName: tin.sender?.fullName ?? null,
              text: tin.recalledAt ? '' : tin.attachmentType ? tomTatDinhKem(tin.text, tin.attachmentType, tin.attachmentName ?? 'tệp') : tomTat(tin.text, 120),
              recalled: !!tin.recalledAt,
              system: !tin.senderId,
            }
          : null,
        lastMessageAt: chat.lastMessageAt ?? chat.createdAt,
        _users: users,
      };
    });
    const loc = q?.trim() ? items.filter((c) => khopTimKiem(q, c.name, c._users)) : items;
    return loc
      .sort((a, b) => +b.lastMessageAt - +a.lastMessageAt)
      .map(({ _users, ...c }) => c);
  }

  async chiTiet(me: AuthUser, chatId: string) {
    const tv = await this.thanhVien(me.id, chatId);
    const chat = await this.prisma.internalChat.findUniqueOrThrow({
      where: { id: chatId },
      select: {
        id: true,
        isGroup: true,
        name: true,
        avatarPath: true,
        createdAt: true,
        members: { select: { role: true, lastReadAt: true, joinedAt: true, user: { select: NGUOI } }, orderBy: { joinedAt: 'asc' } },
      },
    });
    const users = chat.members.map((m) => m.user);
    const other = chat.isGroup ? null : (users.find((u) => u.id !== me.id) ?? null);
    const pinned = await this.prisma.internalMessage.findMany({ where: { chatId, pinnedAt: { not: null }, recalledAt: null }, orderBy: { pinnedAt: 'desc' }, take: 20, select: TIN });
    return {
      id: chat.id,
      isGroup: chat.isGroup,
      name: this.tenHienThi(chat, users, me.id),
      customName: chat.name,
      avatarUrl: chat.isGroup ? (chat.avatarPath ? this.linkAnhNhom(chat.id, chat.avatarPath) : null) : other ? linkAnhNhanVien(other.id, other.avatarPath) : null,
      other: other ? nguoiRa(other) : null,
      myRole: tv.role,
      muted: tv.muted,
      members: chat.members.map((m) => ({ ...nguoiRa(m.user), role: m.role, lastReadAt: m.lastReadAt ?? m.joinedAt })),
      pinned: pinned.map((m) => this.tinRa(m)),
    };
  }

  /** Tin trong hội thoại. Mặc định 50 tin mới nhất, `take` tăng dần khi kéo lên xem tin cũ (tối đa 500); `before` = id tin để tải cũ hơn; `around` = mở tới đúng một tin (từ kết quả tìm). */
  async tin(me: AuthUser, chatId: string, o: { before?: string; around?: string; take?: number }) {
    await this.thanhVien(me.id, chatId);
    const take = Math.min(o.take ?? 50, 500);
    if (o.around) {
      const moc = await this.prisma.internalMessage.findFirst({ where: { id: o.around, chatId }, select: { createdAt: true } });
      if (!moc) throw new NotFoundException('Không tìm thấy tin');
      const [truoc, sau] = await Promise.all([
        this.prisma.internalMessage.findMany({ where: { chatId, createdAt: { lt: moc.createdAt } }, orderBy: { createdAt: 'desc' }, take: 20, select: TIN }),
        this.prisma.internalMessage.findMany({ where: { chatId, createdAt: { gte: moc.createdAt } }, orderBy: { createdAt: 'asc' }, take: 40, select: TIN }),
      ]);
      return { items: [...truoc.reverse(), ...sau].map((m) => this.tinRa(m)), hasMore: truoc.length === 20, newest: sau.length < 40 };
    }
    let lt: Date | undefined;
    if (o.before) {
      const moc = await this.prisma.internalMessage.findFirst({ where: { id: o.before, chatId }, select: { createdAt: true } });
      lt = moc?.createdAt;
    }
    const rows = await this.prisma.internalMessage.findMany({ where: { chatId, ...(lt ? { createdAt: { lt } } : {}) }, orderBy: { createdAt: 'desc' }, take: take + 1, select: TIN });
    return { items: rows.slice(0, take).reverse().map((m) => this.tinRa(m)), hasMore: rows.length > take, newest: true };
  }

  /** Tìm chữ trong một hội thoại (tối đa 50 kết quả mới nhất). */
  async timTrongChat(me: AuthUser, chatId: string, q: string) {
    await this.thanhVien(me.id, chatId);
    const k = q.trim();
    if (k.length < 2) return [];
    const rows = await this.prisma.internalMessage.findMany({
      where: { chatId, senderId: { not: null }, recalledAt: null, text: { contains: k, mode: 'insensitive' } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, text: true, createdAt: true, sender: { select: { fullName: true } } },
    });
    return rows.map((r) => ({ id: r.id, text: tomTat(r.text, 160), senderName: r.sender?.fullName ?? '', createdAt: r.createdAt }));
  }

  /** Ảnh và file đã gửi trong hội thoại. */
  async tepDaGui(me: AuthUser, chatId: string) {
    await this.thanhVien(me.id, chatId);
    const rows = await this.prisma.internalMessage.findMany({
      where: { chatId, attachmentPath: { not: null }, recalledAt: null },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, attachmentType: true, attachmentName: true, attachmentSize: true, createdAt: true, sender: { select: { fullName: true } } },
    });
    return rows.map((r) => ({ id: r.id, url: `/noi-bo/files/${r.id}`, type: r.attachmentType, name: r.attachmentName, size: r.attachmentSize, createdAt: r.createdAt, senderName: r.sender?.fullName ?? '' }));
  }

  /** Đường dẫn file của một tin, chỉ khi mình là thành viên. */
  async duongDanTep(me: AuthUser, messageId: string) {
    const m = await this.prisma.internalMessage.findFirst({
      where: { id: messageId, recalledAt: null, attachmentPath: { not: null }, chat: { members: { some: { userId: me.id } } } },
      select: { attachmentPath: true, attachmentType: true, attachmentName: true },
    });
    if (!m?.attachmentPath || !m.attachmentType) throw new NotFoundException('Không tìm thấy file');
    return { path: m.attachmentPath, type: m.attachmentType, name: m.attachmentName ?? 'tep' };
  }

  async duongDanAnhNhom(me: AuthUser, chatId: string) {
    const c = await this.prisma.internalChat.findFirst({ where: { id: chatId, members: { some: { userId: me.id } } }, select: { avatarPath: true } });
    if (!c?.avatarPath) throw new NotFoundException('Nhóm chưa có ảnh');
    return c.avatarPath;
  }

  // ===== Tạo hội thoại =====

  /** Mở (hoặc tạo) chat 1-1 với một đồng nghiệp. Người kia chỉ thấy khi đã có tin. */
  async moChat1v1(me: AuthUser, userId: string) {
    if (userId === me.id) throw new BadRequestException('Không nhắn cho chính mình được');
    const u = await this.prisma.user.findFirst({ where: { id: userId, isActive: true, role: { not: Role.DIGITAL } }, select: { id: true } });
    if (!u) throw new NotFoundException('Không tìm thấy đồng nghiệp này');
    const directKey = khoaChat1v1(me.id, userId);
    const co = await this.prisma.internalChat.findUnique({ where: { directKey }, select: { id: true } });
    if (co) return { id: co.id };
    try {
      const c = await this.prisma.internalChat.create({
        data: { isGroup: false, directKey, createdById: me.id, members: { create: [{ userId: me.id }, { userId }] } },
        select: { id: true },
      });
      return { id: c.id };
    } catch (e) {
      // Hai người cùng bấm một lúc: chat đã được người kia tạo.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { id: (await this.prisma.internalChat.findUniqueOrThrow({ where: { directKey }, select: { id: true } })).id };
      throw e;
    }
  }

  /** Tạo nhóm (từ một chat 1-1): người tạo là Chủ nhóm, tối thiểu 3 người. */
  async taoNhom(me: AuthUser, dto: { memberIds: string[]; name?: string | null }) {
    const ids = [...new Set(dto.memberIds.filter((id) => id !== me.id))];
    const loi = loiSoNguoiNhom(ids.length + 1);
    if (loi) throw new BadRequestException(loi);
    const users = await this.prisma.user.findMany({ where: { id: { in: ids }, isActive: true, role: { not: Role.DIGITAL } }, select: { id: true, fullName: true } });
    if (users.length !== ids.length) throw new BadRequestException('Có người không còn dùng hệ thống, bạn chọn lại nhé');
    const ten = chuanHoaTenNhom(dto.name);
    const luc = Date.now();
    const chat = await this.prisma.internalChat.create({
      data: {
        isGroup: true,
        name: ten,
        createdById: me.id,
        lastMessageAt: new Date(luc),
        // joinedAt tăng dần để tên nhóm mặc định giữ đúng thứ tự: người tạo, người đang chat 1-1, rồi người thêm vào.
        members: { create: [{ userId: me.id, role: InternalRole.OWNER, joinedAt: new Date(luc - 1000), lastReadAt: new Date(luc + 1) }, ...ids.map((userId, i) => ({ userId, joinedAt: new Date(luc - 999 + i) }))] },
        messages: { create: { text: `${me.fullName} đã tạo nhóm với ${users.map((u) => u.fullName).join(', ')}`, createdAt: new Date(luc) } },
      },
      select: { id: true },
    });
    await this.baoThayDoi(chat.id);
    return { id: chat.id };
  }

  // ===== Tin nhắn =====

  async gui(me: AuthUser, chatId: string, dto: { text?: string; replyToId?: string }, file?: { buffer: Buffer; originalname?: string }) {
    const text = (dto.text ?? '').trim();
    if (!text && !file) throw new BadRequestException('Tin nhắn trống');
    await this.thanhVien(me.id, chatId, { conHoatDong: true });
    if (dto.replyToId) {
      const r = await this.prisma.internalMessage.findFirst({ where: { id: dto.replyToId, chatId }, select: { id: true } });
      if (!r) throw new BadRequestException('Tin được trả lời không thuộc hội thoại này');
    }
    const chat = await this.prisma.internalChat.findUniqueOrThrow({ where: { id: chatId }, select: { isGroup: true, members: { select: { userId: true, muted: true, user: { select: { fullName: true } } } } } });
    const nhac = chat.isGroup ? timNhacTen(text, chat.members.map((m) => ({ id: m.userId, fullName: m.user.fullName })), me.id) : [];
    const luu = file ? await this.tep.luu(file) : null;
    const luc = new Date();
    const m = await this.prisma.$transaction(async (tx) => {
      const tin = await tx.internalMessage.create({
        data: {
          chatId,
          senderId: me.id,
          text,
          replyToId: dto.replyToId ?? null,
          mentions: nhac,
          createdAt: luc,
          ...(luu ? { attachmentPath: luu.path, attachmentType: luu.type, attachmentName: luu.name, attachmentSize: luu.size } : {}),
        },
        select: TIN,
      });
      await tx.internalChat.update({ where: { id: chatId }, data: { lastMessageAt: luc } });
      await tx.internalChatMember.update({ where: { chatId_userId: { chatId, userId: me.id } }, data: { lastReadAt: luc } });
      return tin;
    });
    const tenChat = await this.tenChoNguoi(chatId);
    const xemTruoc = luu ? tomTatDinhKem(text, luu.type, luu.name) : tomTat(text, 120);
    for (const tv of chat.members) {
      this.rt.emitToUser(tv.userId, 'noibo:message', {
        chatId,
        messageId: m.id,
        senderId: me.id,
        senderName: me.fullName,
        chatName: tenChat(tv.userId),
        isGroup: chat.isGroup,
        preview: xemTruoc,
        mentioned: nhac.includes('all') || nhac.includes(tv.userId),
        notify: canBao(tv, me.id, nhac),
      });
    }
    return this.tinRa(m);
  }

  async suaTin(me: AuthUser, messageId: string, text: string) {
    const t = text.trim();
    if (!t) throw new BadRequestException('Tin nhắn trống');
    const m = await this.tinCuaToi(me, messageId);
    const loi = loiSuaTinNoiBo(m, me.id, true);
    if (loi) throw new BadRequestException(loi);
    const chat = await this.prisma.internalChat.findUniqueOrThrow({ where: { id: m.chatId }, select: { isGroup: true, members: { select: { userId: true, user: { select: { fullName: true } } } } } });
    const nhac = chat.isGroup ? timNhacTen(t, chat.members.map((x) => ({ id: x.userId, fullName: x.user.fullName })), me.id) : [];
    const kq = await this.prisma.internalMessage.update({ where: { id: messageId }, data: { text: t, editedAt: new Date(), mentions: nhac }, select: TIN });
    await this.baoThayDoi(m.chatId);
    return this.tinRa(kq);
  }

  async thuHoi(me: AuthUser, messageId: string) {
    const m = await this.tinCuaToi(me, messageId);
    const loi = loiSuaTinNoiBo(m, me.id, false);
    if (loi) throw new BadRequestException(loi);
    const kq = await this.prisma.internalMessage.update({ where: { id: messageId }, data: { recalledAt: new Date(), pinnedAt: null, pinnedById: null }, select: TIN });
    await this.prisma.internalReaction.deleteMany({ where: { messageId } });
    // File vẫn giữ trong nơi lưu (tin lưu vĩnh viễn), chỉ không còn link xem.
    await this.baoThayDoi(m.chatId);
    return this.tinRa(kq);
  }

  async thaBieuCam(me: AuthUser, messageId: string, emoji: string | null) {
    if (emoji !== null && !laBieuCam(emoji)) throw new BadRequestException('Biểu cảm không hợp lệ');
    const m = await this.tinTrongChatCuaToi(me, messageId);
    if (m.recalledAt || !m.senderId) throw new BadRequestException('Không thả biểu cảm vào tin này được');
    const cu = await this.prisma.internalReaction.findUnique({ where: { messageId_userId: { messageId, userId: me.id } }, select: { emoji: true } });
    const sau = bieuCamSau((cu?.emoji as BieuCam | undefined) ?? null, emoji as BieuCam | null);
    if (sau) await this.prisma.internalReaction.upsert({ where: { messageId_userId: { messageId, userId: me.id } }, create: { messageId, userId: me.id, emoji: sau }, update: { emoji: sau, createdAt: new Date() } });
    else if (cu) await this.prisma.internalReaction.delete({ where: { messageId_userId: { messageId, userId: me.id } } });
    await this.baoThayDoi(m.chatId);
    return { emoji: sau };
  }

  /** Ghim / bỏ ghim tin. Thành viên nào cũng ghim được; có dòng hệ thống báo cả nhóm. */
  async ghim(me: AuthUser, messageId: string, ghim: boolean) {
    const m = await this.tinTrongChatCuaToi(me, messageId);
    if (m.recalledAt || !m.senderId) throw new BadRequestException('Không ghim tin này được');
    if (!!m.pinnedAt === ghim) return { ok: true };
    await this.prisma.$transaction(async (tx) => {
      await tx.internalMessage.update({ where: { id: messageId }, data: ghim ? { pinnedAt: new Date(), pinnedById: me.id } : { pinnedAt: null, pinnedById: null } });
      await this.heThong(tx, m.chatId, `${me.fullName} đã ${ghim ? 'ghim' : 'bỏ ghim'} một tin: "${tomTat(m.text || m.attachmentName || 'tệp', 60)}"`);
    });
    await this.baoThayDoi(m.chatId);
    return { ok: true };
  }

  /** Đánh dấu đã đọc tới hiện tại (để người gửi thấy "Đã xem"). */
  async daDoc(me: AuthUser, chatId: string) {
    const tv = await this.thanhVien(me.id, chatId);
    const moi = await this.prisma.internalMessage.findFirst({ where: { chatId, createdAt: { gt: tv.lastReadAt ?? tv.joinedAt }, senderId: { not: me.id } }, select: { id: true } });
    if (!moi) return { ok: true };
    await this.prisma.internalChatMember.update({ where: { chatId_userId: { chatId, userId: me.id } }, data: { lastReadAt: new Date() } });
    await this.baoThayDoi(chatId, 'read');
    return { ok: true };
  }

  async tatThongBao(me: AuthUser, chatId: string, muted: boolean) {
    await this.thanhVien(me.id, chatId);
    await this.prisma.internalChatMember.update({ where: { chatId_userId: { chatId, userId: me.id } }, data: { muted } });
    this.rt.emitToUser(me.id, 'noibo:update', { chatId });
    return { muted };
  }

  // ===== Quản lý nhóm =====

  async doiTen(me: AuthUser, chatId: string, name: string | null) {
    await this.quanLy(me, chatId);
    const ten = chuanHoaTenNhom(name);
    await this.prisma.$transaction(async (tx) => {
      await tx.internalChat.update({ where: { id: chatId }, data: { name: ten } });
      await this.heThong(tx, chatId, ten ? `${me.fullName} đã đổi tên nhóm thành "${ten}"` : `${me.fullName} đã bỏ tên nhóm, nhóm hiện tên các thành viên`);
    });
    await this.baoThayDoi(chatId);
    return { name: ten };
  }

  async doiAnh(me: AuthUser, chatId: string, file: { buffer: Buffer; originalname?: string }) {
    await this.quanLy(me, chatId);
    const cb = await this.tep.chuanBi(file);
    if (!cb.anh) throw new BadRequestException('Ảnh nhóm phải là ảnh JPG, PNG hoặc WebP');
    const luu = await this.tep.luuDaChuanBi(cb);
    const cu = await this.prisma.internalChat.findUniqueOrThrow({ where: { id: chatId }, select: { avatarPath: true } });
    await this.prisma.$transaction(async (tx) => {
      await tx.internalChat.update({ where: { id: chatId }, data: { avatarPath: luu.path } });
      await this.heThong(tx, chatId, `${me.fullName} đã đổi ảnh nhóm`);
    });
    if (cu.avatarPath) await this.tep.xoaTep(cu.avatarPath);
    await this.baoThayDoi(chatId);
    return { avatarUrl: this.linkAnhNhom(chatId, luu.path) };
  }

  async themThanhVien(me: AuthUser, chatId: string, userIds: string[]) {
    await this.quanLy(me, chatId);
    const co = await this.prisma.internalChatMember.findMany({ where: { chatId }, select: { userId: true } });
    const daCo = new Set(co.map((x) => x.userId));
    const moi = [...new Set(userIds)].filter((id) => !daCo.has(id));
    if (!moi.length) throw new BadRequestException('Những người này đã ở trong nhóm');
    if (daCo.size + moi.length > SO_NGUOI_NHOM_TOI_DA) throw new BadRequestException(`Nhóm tối đa ${SO_NGUOI_NHOM_TOI_DA} người`);
    const users = await this.prisma.user.findMany({ where: { id: { in: moi }, isActive: true, role: { not: Role.DIGITAL } }, select: { id: true, fullName: true } });
    if (users.length !== moi.length) throw new BadRequestException('Có người không còn dùng hệ thống, bạn chọn lại nhé');
    await this.prisma.$transaction(async (tx) => {
      await tx.internalChatMember.createMany({ data: users.map((u) => ({ chatId, userId: u.id })) });
      await this.heThong(tx, chatId, `${me.fullName} đã thêm ${users.map((u) => u.fullName).join(', ')} vào nhóm`);
    });
    await this.baoThayDoi(chatId);
    return { ok: true };
  }

  async xoaThanhVien(me: AuthUser, chatId: string, userId: string) {
    const toi = await this.quanLy(me, chatId);
    if (userId === me.id) throw new BadRequestException('Muốn ra khỏi nhóm thì bấm Rời nhóm');
    const ho = await this.prisma.internalChatMember.findUnique({ where: { chatId_userId: { chatId, userId } }, select: { role: true, user: { select: { fullName: true } } } });
    if (!ho) throw new NotFoundException('Người này không còn trong nhóm');
    if (!xoaThanhVienDuoc(toi.role, ho.role)) throw new ForbiddenException('Phó nhóm chỉ xoá được thành viên thường');
    await this.prisma.$transaction(async (tx) => {
      await tx.internalChatMember.delete({ where: { chatId_userId: { chatId, userId } } });
      await this.heThong(tx, chatId, `${me.fullName} đã xoá ${ho.user.fullName} khỏi nhóm`);
    });
    await this.baoThayDoi(chatId);
    this.rt.emitToUser(userId, 'noibo:update', { chatId, removed: true });
    return { ok: true };
  }

  /** Chỉ Chủ nhóm chọn hoặc bỏ Phó nhóm. */
  async doiVaiTro(me: AuthUser, chatId: string, userId: string, role: 'DEPUTY' | 'MEMBER') {
    const toi = await this.quanLy(me, chatId);
    if (toi.role !== 'OWNER') throw new ForbiddenException('Chỉ Chủ nhóm chọn được Phó nhóm');
    const ho = await this.prisma.internalChatMember.findUnique({ where: { chatId_userId: { chatId, userId } }, select: { role: true, user: { select: { fullName: true } } } });
    if (!ho || ho.role === 'OWNER') throw new BadRequestException('Không đổi vai trò người này được');
    if (ho.role === role) return { ok: true };
    await this.prisma.$transaction(async (tx) => {
      await tx.internalChatMember.update({ where: { chatId_userId: { chatId, userId } }, data: { role } });
      await this.heThong(tx, chatId, role === 'DEPUTY' ? `${ho.user.fullName} được chọn làm Phó nhóm` : `${ho.user.fullName} không còn là Phó nhóm`);
    });
    await this.baoThayDoi(chatId);
    return { ok: true };
  }

  async chuyenChuNhom(me: AuthUser, chatId: string, userId: string) {
    const toi = await this.quanLy(me, chatId);
    if (toi.role !== 'OWNER') throw new ForbiddenException('Chỉ Chủ nhóm chuyển được');
    const ho = await this.prisma.internalChatMember.findUnique({ where: { chatId_userId: { chatId, userId } }, select: { user: { select: { fullName: true } } } });
    if (!ho || userId === me.id) throw new BadRequestException('Người này không ở trong nhóm');
    await this.prisma.$transaction(async (tx) => {
      await tx.internalChatMember.update({ where: { chatId_userId: { chatId, userId: me.id } }, data: { role: 'MEMBER' } });
      await tx.internalChatMember.update({ where: { chatId_userId: { chatId, userId } }, data: { role: 'OWNER' } });
      await this.heThong(tx, chatId, `${me.fullName} đã chuyển chủ nhóm cho ${ho.user.fullName}`);
    });
    await this.baoThayDoi(chatId);
    return { ok: true };
  }

  async roiNhom(me: AuthUser, chatId: string) {
    const tv = await this.thanhVien(me.id, chatId, { nhom: true });
    const loi = loiRoiNhom(tv.role);
    if (loi) throw new BadRequestException(loi);
    await this.prisma.$transaction(async (tx) => {
      await tx.internalChatMember.delete({ where: { chatId_userId: { chatId, userId: me.id } } });
      await this.heThong(tx, chatId, `${me.fullName} đã rời nhóm`);
    });
    await this.baoThayDoi(chatId);
    this.rt.emitToUser(me.id, 'noibo:update', { chatId, removed: true });
    return { ok: true };
  }

  /** Giải tán: chỉ Chủ nhóm. Nhóm ẩn với mọi người, tin vẫn giữ trong database. */
  async giaiTan(me: AuthUser, chatId: string) {
    const toi = await this.quanLy(me, chatId);
    if (toi.role !== 'OWNER') throw new ForbiddenException('Chỉ Chủ nhóm giải tán được nhóm');
    const ds = await this.prisma.internalChatMember.findMany({ where: { chatId }, select: { userId: true } });
    await this.prisma.internalChat.update({ where: { id: chatId }, data: { dissolvedAt: new Date() } });
    for (const d of ds) this.rt.emitToUser(d.userId, 'noibo:update', { chatId, removed: true });
    return { ok: true };
  }

  // ===== Phụ trợ =====

  private async thanhVien(userId: string, chatId: string, o: { conHoatDong?: boolean; nhom?: boolean } = {}) {
    const tv = await this.prisma.internalChatMember.findUnique({
      where: { chatId_userId: { chatId, userId } },
      select: { role: true, muted: true, lastReadAt: true, joinedAt: true, chat: { select: { dissolvedAt: true, isGroup: true } } },
    });
    if (!tv) throw new NotFoundException('Bạn không ở trong hội thoại này');
    if (tv.chat.dissolvedAt) throw new BadRequestException('Nhóm đã giải tán');
    if (o.nhom && !tv.chat.isGroup) throw new BadRequestException('Đây không phải nhóm');
    return tv;
  }

  private async quanLy(me: AuthUser, chatId: string) {
    const tv = await this.thanhVien(me.id, chatId, { nhom: true });
    if (!quanLyDuoc(tv.role)) throw new ForbiddenException('Chỉ Chủ nhóm hoặc Phó nhóm làm được việc này');
    return tv;
  }

  private async tinTrongChatCuaToi(me: AuthUser, messageId: string) {
    const m = await this.prisma.internalMessage.findFirst({
      where: { id: messageId, chat: { dissolvedAt: null, members: { some: { userId: me.id } } } },
      select: { id: true, chatId: true, senderId: true, text: true, recalledAt: true, pinnedAt: true, attachmentPath: true, attachmentName: true },
    });
    if (!m) throw new NotFoundException('Không tìm thấy tin');
    return m;
  }

  private async tinCuaToi(me: AuthUser, messageId: string) {
    return this.tinTrongChatCuaToi(me, messageId);
  }

  private heThong(tx: Tx, chatId: string, text: string) {
    const luc = new Date();
    return Promise.all([tx.internalMessage.create({ data: { chatId, text, createdAt: luc } }), tx.internalChat.update({ where: { id: chatId }, data: { lastMessageAt: luc } })]);
  }

  /** Báo mọi thành viên tải lại hội thoại này (danh sách, chi tiết, tin). */
  private async baoThayDoi(chatId: string, kind?: 'read') {
    const ds = await this.prisma.internalChatMember.findMany({ where: { chatId }, select: { userId: true } });
    for (const d of ds) this.rt.emitToUser(d.userId, 'noibo:update', { chatId, kind });
  }

  private tenHienThi(chat: { isGroup: boolean; name: string | null }, users: { id: string; fullName: string }[], meId: string) {
    if (chat.isGroup) return chat.name ?? tenNhomMacDinh(users.map((u) => u.fullName));
    return users.find((u) => u.id !== meId)?.fullName ?? 'Đồng nghiệp';
  }

  /** Tên hội thoại theo từng người nhận (chat 1-1 mỗi bên thấy tên người kia). */
  private async tenChoNguoi(chatId: string) {
    const c = await this.prisma.internalChat.findUniqueOrThrow({ where: { id: chatId }, select: { isGroup: true, name: true, members: { select: { user: { select: { id: true, fullName: true } } }, orderBy: { joinedAt: 'asc' } } } });
    const users = c.members.map((m) => m.user);
    return (userId: string) => this.tenHienThi(c, users, userId);
  }

  private linkAnhNhom(chatId: string, path: string) {
    return `/noi-bo/chats/${chatId}/avatar?v=${encodeURIComponent(path.split('/').pop()?.split('.')[0]?.slice(0, 12) ?? '1')}`;
  }

  private tinRa(m: TinRow) {
    const thuHoi = !!m.recalledAt;
    return {
      id: m.id,
      chatId: m.chatId,
      senderId: m.senderId,
      senderName: m.sender?.fullName ?? null,
      system: !m.senderId,
      text: thuHoi ? '' : m.text,
      mentions: thuHoi ? [] : m.mentions,
      replyTo: m.replyTo
        ? { id: m.replyTo.id, senderName: m.replyTo.sender?.fullName ?? '', text: m.replyTo.recalledAt ? '' : tomTat(m.replyTo.text || m.replyTo.attachmentName || 'Tệp', 120), recalled: !!m.replyTo.recalledAt }
        : null,
      attachment: !thuHoi && m.attachmentPath && m.attachmentType ? { url: `/noi-bo/files/${m.id}`, type: m.attachmentType, name: m.attachmentName ?? 'tep', size: m.attachmentSize ?? 0 } : null,
      editedAt: m.editedAt,
      recalled: thuHoi,
      pinnedAt: m.pinnedAt,
      reactions: m.reactions.map((r) => ({ userId: r.userId, name: r.user.fullName, emoji: r.emoji })),
      createdAt: m.createdAt,
    };
  }
}
