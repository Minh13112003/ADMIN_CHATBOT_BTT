import { boDau, chuanHoaSoDienThoai } from './text';

/** Nhận số di động VN và số quốc tế có dấu +, một số duy nhất trong câu khách; loại URL, chuỗi số dài và giá tiền. */
export function phoneFromCustomerText(text: string): string | null {
  const clean = text.replace(/https?:\/\/[^\s]+/gi, ' ').replace(/(?:sđt|sdt|phone|zalo)(?=\+?\d)/giu, '$& ');
  const matches = clean.matchAll(/(?<![\p{L}\p{N}+])(?:\+[1-9](?:[ .-]*\d){6,14}|(?:0|84)[ .-]*[35789][ .-]*(?:\d[ .-]*){7}\d)(?![\p{L}\p{N}])/gu);
  const phones = new Set<string>();
  for (const match of matches) {
    const start = match.index!;
    const end = start + match[0].length;
    const prefix = boDau(clean.slice(Math.max(0, start - 35), start)).toLowerCase();
    if (/(?:\b(?:cccd|cmnd|stk|passport)|so tai khoan|ma don|ma tour|ma booking|ho chieu)\s*[:=]?\s*$/.test(prefix)) continue;
    if (/[\p{L}\d][.-]$/u.test(clean.slice(0, start)) || /[0-9][ .-]+$/.test(clean.slice(0, start)) || /^[ .-]+[0-9]/.test(clean.slice(end))) continue;
    if (/^\s*(?:đồng|vnd|vnđ|đ|₫|triệu|nghìn)(?![\p{L}])/iu.test(clean.slice(end))) continue;
    const phone = chuanHoaSoDienThoai(match[0]);
    if (phone) phones.add(phone);
  }
  return phones.size === 1 ? [...phones][0] : null;
}
