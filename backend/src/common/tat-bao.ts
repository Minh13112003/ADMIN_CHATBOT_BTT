/**
 * Sale tắt báo "khách cần nhân viên" kèm lý do (chủ dự án yêu cầu 2026-12-31). Mã lý do phải khớp `LY_DO_TAT_BAO` ở frontend `lib/labels.ts`.
 * `baoNham`: lần báo này không phải nhu cầu thật nên bỏ khỏi số "Liên hệ" của thống kê.
 */
export const LY_DO_TAT_BAO = {
  QUANG_CAO: { ten: 'Quảng cáo, chào bán dịch vụ', baoNham: true },
  NHAN_SAI: { ten: 'Nhận diện sai, khách không cần nhân viên', baoNham: true },
  TIN_RAC: { ten: 'Tin rác, nhắn thử hoặc nhắn nhầm', baoNham: true },
  DA_LIEN_HE: { ten: 'Đã gọi hoặc nhắn khách ở kênh khác', baoNham: false },
  TRUNG: { ten: 'Trùng với hội thoại khác của khách', baoNham: false },
  KHACH_THOI: { ten: 'Khách báo không cần hỗ trợ nữa', baoNham: false },
  KHAC: { ten: 'Lý do khác', baoNham: false },
} as const;
export type MaLyDoTatBao = keyof typeof LY_DO_TAT_BAO;
export const MA_LY_DO_TAT_BAO = Object.keys(LY_DO_TAT_BAO) as MaLyDoTatBao[];

/** "Lý do khác" bắt buộc ghi rõ. null = hợp lệ. */
export function loiLyDo(ma: MaLyDoTatBao, ghiChu?: string | null): string | null {
  return ma === 'KHAC' && !ghiChu?.trim() ? 'Ghi rõ lý do tắt báo' : null;
}

export function moTaLyDo(ma: string, ghiChu?: unknown): string {
  const ten = (LY_DO_TAT_BAO as Record<string, { ten: string }>)[ma]?.ten ?? 'Lý do khác';
  const chu = typeof ghiChu === 'string' ? ghiChu.trim() : '';
  return !chu ? ten : ma === 'KHAC' ? chu : `${ten} (${chu})`;
}
