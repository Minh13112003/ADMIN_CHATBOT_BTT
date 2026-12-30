import { boDau } from './text';

// Nhận diện tin chào bán dịch vụ / mời hợp tác gửi vào Trang (chủ dự án yêu cầu 2026-12-28). Bug thật: tin mời bảo hiểm có chữ "tai nạn",
// "cấp cứu" nên bị tính là khách cần nhân viên gấp. Thà bỏ sót quảng cáo còn hơn làm mất khách thật, nên phải đủ cả hai dấu hiệu
// (tự giới thiệu là bên bán VÀ có lời chào mời), tin đủ dài, và không có dấu hiệu nào của khách mua tour.

export const NHAN_QUANG_CAO = 'Quảng cáo';
const DAI_TOI_THIEU = 60;

const XUNG = '(?:ben (?:em|minh|toi|tui|chung (?:em|toi|minh))|cong ty (?:em|minh|toi|chung (?:em|toi|minh))|chung (?:em|toi|minh)|(?:em|minh|toi) (?:ben|la|dang)|don vi)';
/** Tự giới thiệu là bên cung cấp. So trên chữ bỏ dấu, chỉ còn chữ số và khoảng trắng. */
const BEN_BAN = new RegExp(`\\b${XUNG}(?: \\w+){0,6} (?:cung cap|kinh doanh|phan phoi|san xuat|cho thue|khai thac|thiet ke|dai dien kinh doanh|nhan chay|nhan lam|ho tro vay)\\b`);
/** "chuyên" phải so có dấu: bỏ dấu thì trùng "chuyển tiền", "lỡ chuyến bay". */
const CHUYEN = /(?:bên|công ty|chúng|đơn vị)(?: [^\s.,!?]+){0,4} chuyên /;

const CHAO_MOI = [
  /\bhop tac\b/,
  /\b(?:chiet khau|hoa hong|phi uu dai|gia uu dai|uu dai (?:dac biet )?danh (?:cho|rieng))\b/,
  /\b(?:gioi thieu|chao|de xuat)(?: \w+){0,3} (?:dich vu|san pham|giai phap|goi|chuong trinh)\b/,
  /\b(?:gui|chuyen)(?: \w+){0,6} (?:bo phan|phong ban|nguoi)(?: \w+){0,2} (?:lien quan|phu trach|marketing|mua hang|kinh doanh)\b/,
  /\b(?:profile|catalogue|catalog|ho so nang luc|bang gia dich vu|bao gia dich vu)\b/,
  /\b(?:chay quang cao|chay ads|facebook ads|google ads|tang (?:like|follow|tuong tac)|thiet ke website|dich vu seo|vay von|vay tin chap)\b/,
];

/** Khách mua tour, khách đã đặt, khách đang gặp sự cố, hoặc đối tác gửi khách: không bao giờ coi là quảng cáo. */
const KHACH_THAT = new RegExp(
  '\\b(?:' +
    [
      '(?:dat|mua|dang ky|hoi|chot|huy|doi|book) (?:\\w+ )?tour', '(?:gia|bao gia|lich) tour', 'tour (?:toi|minh|em|anh|chi) (?:da )?dat',
      'da (?:dat|coc|thanh toan)', 'ma (?:don|tour)', 'hoan tien', 'khieu nai', 'lich khoi hanh', 'nguoi lon', 'tre em',
      'tu van (?:giup |cho |ho )?(?:em|minh|toi|anh|chi|gia dinh)', '(?:muon|can|du dinh|dinh) (?:di|to chuc)', 'team ?building', 'gui khach', 'doan khach',
      '(?:dang|vua) bi', 'bi (?:lac|ket|mat|trom|cuop|thuong)', 'cuu (?:em|minh|toi|voi)',
    ].join('|') +
    ')\\b',
);

export function laTinQuangCao(text: string): boolean {
  const thuong = text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  if (thuong.length < DAI_TOI_THIEU) return false;
  const t = boDau(thuong).replace(/[^a-z0-9]+/g, ' ');
  if (KHACH_THAT.test(t)) return false;
  return (BEN_BAN.test(t) || CHUYEN.test(thuong)) && CHAO_MOI.some((m) => m.test(t));
}
