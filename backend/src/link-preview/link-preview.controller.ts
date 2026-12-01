import { BadRequestException, Controller, Get, Logger, Query } from '@nestjs/common';
import { lookup } from 'dns/promises';
import { docTheMeta, ipNoiBo, linkHopLe, type TheLink } from '../common/link-preview';

const LUU_TAM_MS = 6 * 3600_000;
const TOI_DA_LUU = 500;
const TOI_DA_BYTE = 512 * 1024;

/**
 * Thẻ xem trước cho link trong tin nhắn (như Zalo), 2026-12-01. Cần đăng nhập (AuthGuard toàn cục).
 * Chống SSRF: chỉ https cổng 443, phân giải tên miền rồi từ chối IP nội bộ, tự đi theo chuyển hướng (tối đa 3) và kiểm tra lại từng bước,
 * chỉ đọc HTML, tối đa 512 KB, 5 giây. Kết quả (cả khi lỗi) lưu tạm trong bộ nhớ 6 giờ.
 */
@Controller('link-preview')
export class LinkPreviewController {
  private log = new Logger('LinkPreview');
  private luu = new Map<string, { het: number; the: TheLink }>();

  @Get()
  async xem(@Query('url') url?: string): Promise<TheLink> {
    const u = linkHopLe(url ?? '');
    if (!u) throw new BadRequestException('Link không xem trước được');
    const khoa = u.toString();
    const cu = this.luu.get(khoa);
    if (cu && cu.het > Date.now()) return cu.the;
    let the: TheLink = { url: khoa, site: u.hostname.replace(/^www\./, ''), title: null, description: null, image: null };
    try {
      the = await this.tai(u);
    } catch (e) {
      this.log.debug(`Không xem trước được ${u.hostname}: ${(e as Error).message}`);
    }
    if (this.luu.size >= TOI_DA_LUU) this.luu.delete(this.luu.keys().next().value!);
    this.luu.set(khoa, { het: Date.now() + LUU_TAM_MS, the });
    return the;
  }

  private async tai(dau: URL): Promise<TheLink> {
    let u = dau;
    for (let lan = 0; lan < 4; lan++) {
      const ds = await lookup(u.hostname, { all: true });
      if (!ds.length || ds.some((d) => ipNoiBo(d.address))) throw new Error('địa chỉ nội bộ');
      const r = await fetch(u, {
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BTTChatAdmin/1.0; +link-preview)', Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'vi,en;q=0.8' },
      });
      if (r.status >= 300 && r.status < 400) {
        const toi = r.headers.get('location');
        const moi = toi ? linkHopLe(new URL(toi, u).toString()) : null;
        if (!moi) throw new Error('chuyển hướng không hợp lệ');
        u = moi;
        continue;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      if (!/text\/html|xhtml/i.test(r.headers.get('content-type') ?? '')) throw new Error('không phải trang web');
      return docTheMeta(await this.docGioiHan(r), dau.toString());
    }
    throw new Error('chuyển hướng quá nhiều');
  }

  /** Đọc tối đa 512 KB đầu của trang (thẻ meta nằm ở <head>), bỏ phần còn lại. */
  private async docGioiHan(r: Response): Promise<string> {
    const reader = r.body?.getReader();
    if (!reader) return '';
    const phan: Uint8Array[] = [];
    let tong = 0;
    while (tong < TOI_DA_BYTE) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      phan.push(value);
      tong += value.length;
    }
    await reader.cancel().catch(() => undefined);
    return new TextDecoder('utf-8').decode(Buffer.concat(phan));
  }
}
