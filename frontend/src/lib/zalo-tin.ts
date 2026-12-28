/**
 * Làm gọn chữ của tin Zalo trước khi hiện (2026-12-01, chủ dự án báo khách gửi link / ảnh từ Zalo hiện khó đọc).
 * - "[Khách gửi ảnh: https://...]" (ảnh máy chủ chưa tải về được): tách link ra để khung chat hiện thành ảnh.
 * - "https://a [Khách gửi liên kết: https://a]" (tin cũ, link lặp 2 lần): bỏ phần trong ngoặc.
 * Dùng cho cả tin cũ đã lưu theo kiểu này trong database.
 */
const ANH = /\s*\[(?:Khách|OA|Trang) gửi (?:ảnh|ảnh động|sticker)(?: "[^"\]]*")?: (https:\/\/[^\s\]]+)\]/g;
const LIEN_KET = /\s*\[(?:Khách|OA|Trang) gửi liên kết(?: "[^"\]]*")?: (https?:\/\/[^\s\]]+)\]/g;

/** Tệp (PDF...) máy chủ chưa tải về được: "[OA gửi tệp "tên.pdf": https://...]" ("Trang" với Facebook) hiện thành thẻ tệp. */
const TEP = /\s*\[(?:Khách|OA|Trang) gửi tệp(?: "([^"\]]*)")?: (https:\/\/[^\s\]]+)\]/g;

/** Tin thu hồi trên Zalo: giữ dòng tin, thay chữ bằng câu này (khớp `TIN_DA_THU_HOI` ở backend). */
export const TIN_DA_THU_HOI = 'Tin nhắn đã được thu hồi';

/** Sticker Zalo có dòng "[Mã sticker Zalo: …]" do webhook thêm. Tách mã ra để hiện sticker trơn, không khung. */
export function maStickerZalo(text: string | null): string | null {
  const k = (text ?? '').trim().match(/^\[Mã sticker Zalo: ([^\]]*)\]$/);
  return k ? k[1].trim() : null;
}

/** Tên tệp ở cuối đường dẫn link (link Facebook có sẵn tên), không có đuôi tệp thì null. */
function tenTuLink(url: string): string | null {
  try {
    const ten = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
    return /\.[a-z0-9]{2,5}$/i.test(ten) ? ten : null;
  } catch {
    return null;
  }
}

export function tachTinZalo(text: string): { text: string; anh: string[]; tep: { ten: string | null; url: string }[] } {
  const anh: string[] = [];
  const tep: { ten: string | null; url: string }[] = [];
  let chu = text.replace(ANH, (_, url: string) => {
    anh.push(url);
    return '';
  });
  chu = chu.replace(TEP, (_, ten: string | undefined, url: string) => {
    tep.push({ ten: ten?.trim() || tenTuLink(url), url });
    return '';
  });
  chu = chu.replace(LIEN_KET, (_, url: string, offset: number, toan: string) => {
    const conLai = toan.slice(0, offset) + toan.slice(offset + _.length);
    return conLai.includes(url) ? '' : `\n${url}`;
  });
  return { text: chu.trim(), anh, tep };
}

/** Tách chữ thành đoạn thường và đoạn link (http/https), để link bấm được. */
const LINK = /https?:\/\/[^\s<>"\]]+[^\s<>"\].,;:!?)]/g;
export function tachLink(text: string): { link: boolean; s: string }[] {
  const ra: { link: boolean; s: string }[] = [];
  let tu = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index! > tu) ra.push({ link: false, s: text.slice(tu, m.index) });
    ra.push({ link: true, s: m[0] });
    tu = m.index! + m[0].length;
  }
  if (tu < text.length) ra.push({ link: false, s: text.slice(tu) });
  return ra;
}

/** Chữ hiện cho một link: bỏ "https://", "www.", bỏ phần ?... khi dài; quá 48 ký tự thì cắt và thêm "…". Bấm vẫn mở link đầy đủ. */
export function rutGonLink(url: string): string {
  let s = url.replace(/^https?:\/\//, '').replace(/^www\./, '');
  if (s.length > 48) s = s.replace(/\?.*$/, '');
  return s.length > 48 ? `${s.slice(0, 46)}…` : s;
}
