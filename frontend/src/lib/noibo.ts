/** Chat nội bộ giữa nhân viên (2026-12-08). Kiểu dữ liệu khớp backend/src/noi-bo/noi-bo.service.ts. */
import type { ReactionKey } from './types';

export type NguoiNoiBo = { id: string; fullName: string; email: string; position: string | null; avatarUrl: string | null; isActive: boolean };
export type VaiTroNhom = 'OWNER' | 'DEPUTY' | 'MEMBER';

export type ChatNoiBo = {
  id: string;
  isGroup: boolean;
  name: string;
  avatarUrl: string | null;
  other: NguoiNoiBo | null;
  memberCount: number;
  muted: boolean;
  unread: number;
  mentioned: boolean;
  lastMessage: { senderId: string | null; senderName: string | null; text: string; recalled: boolean; system: boolean } | null;
  lastMessageAt: string;
};

export type TinNoiBo = {
  id: string;
  chatId: string;
  senderId: string | null;
  senderName: string | null;
  system: boolean;
  text: string;
  mentions: string[];
  replyTo: { id: string; senderName: string; text: string; recalled: boolean } | null;
  attachment: { url: string; type: string; name: string; size: number } | null;
  editedAt: string | null;
  recalled: boolean;
  pinnedAt: string | null;
  reactions: { userId: string; name: string; emoji: ReactionKey }[];
  createdAt: string;
};

export type ChiTietNoiBo = {
  id: string;
  isGroup: boolean;
  name: string;
  customName: string | null;
  avatarUrl: string | null;
  other: NguoiNoiBo | null;
  myRole: VaiTroNhom;
  muted: boolean;
  members: (NguoiNoiBo & { role: VaiTroNhom; lastReadAt: string })[];
  pinned: TinNoiBo[];
};

export type TrangTin = { items: TinNoiBo[]; hasMore: boolean; newest: boolean };
export type NguoiTimThay = NguoiNoiBo & { chatId: string | null };

export const NHAC_TAT_CA = 'all';
export const CHU_TAT_CA = 'Tất cả';
export const TEN_VAI_TRO: Record<VaiTroNhom, string> = { OWNER: 'Chủ nhóm', DEPUTY: 'Phó nhóm', MEMBER: 'Thành viên' };
export const quanLyDuoc = (v: VaiTroNhom | undefined) => v === 'OWNER' || v === 'DEPUTY';

/** Tên gọi = chữ cuối của họ tên. */
export const tenGoi = (hoTen: string) => hoTen.trim().split(/\s+/).pop() ?? hoTen;

/** Gmail đầy đủ (chỉ khi đó mới tìm người chưa từng nhắn). */
export const laEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
