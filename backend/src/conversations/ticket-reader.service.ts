import { BadRequestException, HttpException, Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { lookup } from 'dns/promises';
import { copyFile, mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';
import type { Worker } from 'tesseract.js';
import { ANH_TOI_DA_DIEM_ANH, xepHangAnh } from '../common/anh';
import { GIOI_HAN_TEP_TOI_DA, loiTep, nhanRaLoaiTep } from '../common/attachments';
import { homNayVN } from '../common/app-booking';
import { docVe, linkTaiVe, type KetQuaDocVe, type LoiDocVe } from '../common/doc-ve';
import { ipNoiBo, linkHopLe } from '../common/link-preview';
import { docOffice } from '../common/office';

const OCR_HET_GIO_MS = 40_000;
const OCR_NGHI_MS = 2 * 60_000;
const OCR_CHO_TOI_DA = 5;
const PDF_TOI_DA_TRANG = 5;
const TAI_HET_GIO_MS = 20_000;

// unpdf chỉ có bản ESM; TypeScript đổi import() thành require() nên phải gọi qua đây.
type Pdf = { numPages: number; getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>; loadingTask: { destroy(): Promise<void> } };
type AnhPdf = { data: Uint8ClampedArray; width: number; height: number };
const nhapEsm = new Function('t', 'return import(t)') as (t: string) => Promise<{ getDocumentProxy(b: Uint8Array): Promise<Pdf>; extractImages(p: Pdf, trang: number): Promise<AnhPdf[]> }>;

type Doc = KetQuaDocVe | LoiDocVe;
const muc = (k: Doc) => ('loi' in k ? 0 : k.thieu ? 1 : 2);

/**
 * Đọc vé máy bay từ ảnh, PDF, Word, Excel hoặc link, chạy hoàn toàn trên máy chủ này (chủ dự án chốt 2026-12-31: không gửi vé
 * cho AI). Ảnh đọc bằng Tesseract, mỗi lúc một ảnh; bộ đọc tự tắt sau 2 phút rảnh để trả RAM. Không lưu, không ghi log nội dung vé.
 */
@Injectable()
export class TicketReaderService implements OnModuleDestroy {
  private log = new Logger('DocVe');
  private bo: Promise<Worker> | null = null;
  private hen?: NodeJS.Timeout;
  private hang: Promise<unknown> = Promise.resolve();
  private cho = 0;

  async doc(nguon: { file?: { buffer: Buffer }; link?: string }): Promise<KetQuaDocVe> {
    if (!nguon.file && !nguon.link?.trim()) throw new BadRequestException('Dán ảnh, chọn file hoặc nhập link vé');
    const b = nguon.file ? nguon.file.buffer : await this.tai(nguon.link!.trim());
    let k: Doc;
    try {
      k = await this.docTep(b);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.log.warn(`Không đọc được file vé: ${(e as Error).name}`);
      throw new BadRequestException('Không mở được file này. File có thể bị hỏng hoặc đặt mật khẩu, bạn chụp màn hình vé rồi dán ảnh nhé');
    }
    if ('loi' in k) throw new BadRequestException(k.loi);
    return k;
  }

  private async docTep(b: Buffer): Promise<Doc> {
    const nay = homNayVN(new Date());
    if (b.length > 4 && b.toString('latin1', 0, 2) === 'PK') {
      const o = docOffice(b);
      if (!o) throw new BadRequestException('Chỉ đọc được ảnh, PDF, Word (.docx) hoặc Excel (.xlsx)');
      const k = docVe(o.chu, nay);
      // Word / Excel chỉ dán ảnh chụp vé bên trong.
      return muc(k) === 2 || !o.anh.length ? k : this.totNhat([k, await this.docAnh(o.anh.map((x) => Buffer.from(x)), nay)]);
    }
    if (b.length > 8 && b.readUInt32BE(0) === 0xd0cf11e0) throw new BadRequestException('File Word / Excel đời cũ (.doc, .xls) hoặc có mật khẩu. Bạn lưu lại dạng .docx, .xlsx hoặc PDF nhé');
    if (loiTep(b)) throw new BadRequestException(nhanRaLoaiTep(b) ? loiTep(b)! : 'Chỉ đọc được ảnh (JPG, PNG, WebP), PDF, Word (.docx) hoặc Excel (.xlsx)');
    return nhanRaLoaiTep(b)!.anh ? this.docAnh([b], nay) : this.docPdf(b, nay);
  }

  private totNhat(ds: Doc[]): Doc {
    return ds.reduce((a, x) => (muc(x) > muc(a) ? x : a));
  }

  private async docPdf(b: Buffer, nay: string): Promise<Doc> {
    const { getDocumentProxy, extractImages } = await nhapEsm('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(b));
    try {
      const n = Math.min(pdf.numPages, PDF_TOI_DA_TRANG);
      const trang: string[] = [];
      for (let i = 1; i <= n; i++) trang.push(xepDong((await (await pdf.getPage(i)).getTextContent()).items as ManhChu[]));
      const chu = trang.join('\n');
      const k = docVe(chu, nay);
      if (chu.replace(/\s/g, '').length > 80) return k;
      // PDF quét từ giấy: không có chữ, lấy ảnh bên trong ra đọc.
      const anh: Buffer[] = [];
      for (let i = 1; i <= Math.min(n, 2); i++) {
        for (const a of await extractImages(pdf, i)) {
          if (a.width < 400 || a.height < 200 || a.width * a.height > ANH_TOI_DA_DIEM_ANH) continue;
          anh.push(await sharp(Buffer.from(a.data.buffer, a.data.byteOffset, a.data.byteLength), { raw: { width: a.width, height: a.height, channels: (a.data.length / (a.width * a.height)) as 1 | 3 | 4 } }).png().toBuffer());
        }
      }
      return anh.length ? this.docAnh(anh.sort((x, y) => y.length - x.length).slice(0, 2), nay) : k;
    } finally {
      await pdf.loadingTask.destroy();
    }
  }

  private async docAnh(ds: Buffer[], nay: string): Promise<Doc> {
    if (this.cho >= OCR_CHO_TOI_DA) throw new ServiceUnavailableException('Đang có nhiều vé chờ đọc, bạn thử lại sau ít giây nhé');
    this.cho++;
    const viec = this.hang.then(() => this.nhanChu(ds, nay));
    this.hang = viec.catch(() => undefined);
    try {
      return await viec;
    } finally {
      this.cho--;
    }
  }

  private async nhanChu(ds: Buffer[], nay: string): Promise<Doc> {
    let anh: Buffer[];
    try {
      anh = await Promise.all(ds.map((x) => xepHangAnh(async () => {
        const a = sharp(x, { limitInputPixels: ANH_TOI_DA_DIEM_ANH }).rotate().flatten({ background: '#ffffff' });
        const { width = 1000, height = 1000 } = await a.metadata();
        // Phóng ảnh chụp màn hình nhỏ lên, thu ảnh máy ảnh xuống: chữ cao khoảng 30 điểm ảnh thì đọc đúng nhất.
        const canh = Math.min(3000, Math.max(2000, Math.max(width, height) * (Math.max(width, height) < 1500 ? 2 : 1)));
        return a.resize({ width: canh, height: canh, fit: 'inside' }).grayscale().normalize().png().toBuffer();
      })));
    } catch {
      throw new BadRequestException('Không đọc được ảnh này, bạn thử ảnh khác nhé');
    }
    clearTimeout(this.hen);
    let dong: NodeJS.Timeout | undefined;
    try {
      const chay = async () => {
        const w = await (this.bo ??= this.moBo());
        const kq: Doc[] = [];
        // 6: coi ảnh là một khối chữ, hợp với bảng. Chưa đủ thông tin thì đọc lại kiểu tự tìm khung (3).
        for (const kieu of ['6', '3']) {
          await w.setParameters({ tessedit_pageseg_mode: kieu as never, preserve_interword_spaces: '1' });
          const chu: string[] = [];
          for (const x of anh) chu.push((await w.recognize(x)).data.text);
          kq.push(docVe(chu.join('\n'), nay));
          if (muc(kq[kq.length - 1]) === 2) break;
        }
        return this.totNhat(kq);
      };
      return await Promise.race([chay(), new Promise<never>((_, hong) => { dong = setTimeout(() => hong(new Error('ocr het gio')), OCR_HET_GIO_MS); })]);
    } catch (e) {
      void this.tatBo();
      this.log.warn(`Đọc ảnh vé lỗi: ${(e as Error)?.message ?? e}`);
      throw new ServiceUnavailableException('Đọc ảnh lâu quá hoặc bị lỗi, bạn thử lại hoặc dùng file PDF nhé');
    } finally {
      clearTimeout(dong);
      this.hen = setTimeout(() => void this.tatBo(), OCR_NGHI_MS);
      this.hen.unref();
    }
  }

  /** Dữ liệu chữ tiếng Việt, tiếng Anh nằm trong gói cài sẵn, không tải từ mạng. */
  private async moBo(): Promise<Worker> {
    const { createWorker } = await import('tesseract.js');
    // Tesseract chỉ nhận một thư mục chứa mọi ngôn ngữ, còn mỗi ngôn ngữ là một gói riêng: chép tạm vào chung một chỗ rồi dọn.
    const cho = await mkdtemp(join(tmpdir(), 'btt-ocr-'));
    try {
      for (const n of ['vie', 'eng']) await copyFile(require.resolve(`@tesseract.js-data/${n}/4.0.0_best_int/${n}.traineddata.gz`), join(cho, `${n}.traineddata.gz`));
      return await createWorker(['vie', 'eng'], 1, { langPath: cho, cacheMethod: 'none', errorHandler: () => undefined });
    } finally {
      await rm(cho, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  private async tatBo() {
    const w = this.bo;
    this.bo = null;
    if (w) await w.then((x) => x.terminate()).catch(() => undefined);
  }

  async onModuleDestroy() {
    clearTimeout(this.hen);
    await this.tatBo();
  }

  /** Tải file từ link sale dán. Chống SSRF như xem trước link: chỉ https, từ chối IP nội bộ, kiểm tra lại mỗi lần chuyển hướng. */
  private async tai(link: string): Promise<Buffer> {
    const dau = linkHopLe(link);
    if (!dau) throw new BadRequestException('Link chưa đúng. Bạn dán link chia sẻ bắt đầu bằng https://');
    const khongMo = 'Không mở được link. Bạn bật quyền "Bất kỳ ai có đường liên kết đều xem được" rồi thử lại, hoặc tải file về rồi chọn file nhé';
    let u = linkTaiVe(dau);
    let r: Response | undefined;
    const het = AbortSignal.timeout(TAI_HET_GIO_MS);
    try {
      for (let lan = 0; lan < 6; lan++) {
        const ip = await lookup(u.hostname, { all: true });
        if (!ip.length || ip.some((d) => ipNoiBo(d.address))) throw new Error('dia chi noi bo');
        const x = await fetch(u, { redirect: 'manual', signal: het, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TicketReader/1.0)' } });
        if (x.status < 300 || x.status >= 400) { r = x; break; }
        await x.body?.cancel();
        const toi = linkHopLe(new URL(x.headers.get('location') ?? '', u).toString());
        if (!toi || toi.hostname === 'accounts.google.com' || toi.hostname === 'login.microsoftonline.com') throw new Error('can dang nhap');
        u = toi;
      }
      if (!r?.ok || !r.body) throw new Error(`HTTP ${r?.status}`);
      const phan: Uint8Array[] = [];
      let tong = 0;
      for await (const x of r.body as unknown as AsyncIterable<Uint8Array>) {
        tong += x.length;
        if (tong > GIOI_HAN_TEP_TOI_DA) throw new BadRequestException(`File quá lớn, tối đa ${GIOI_HAN_TEP_TOI_DA / 1024 / 1024} MB`);
        phan.push(x);
      }
      const b = Buffer.concat(phan);
      if (/^\s*(<!doctype html|<html)/i.test(b.toString('latin1', 0, 200))) throw new BadRequestException(`Link này mở ra trang web, không phải file vé. ${khongMo.replace('Không mở được link. ', '')}`);
      return b;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.log.warn(`Không tải được link vé từ ${u.hostname}: ${(e as Error).message}`);
      throw new BadRequestException(khongMo);
    }
  }
}

type ManhChu = { str?: string; transform?: number[]; width?: number };
/** PDF chỉ có từng mảnh chữ kèm toạ độ: gom mảnh cùng độ cao thành một dòng, khoảng cách lớn thành tab. */
export function xepDong(ds: ManhChu[]): string {
  const m = ds.filter((x) => x.str?.trim() && x.transform).map((x) => ({ s: x.str!, x: x.transform![4], y: x.transform![5], w: x.width ?? 0, c: Math.hypot(x.transform![2], x.transform![3]) || 10 }));
  m.sort((a, b) => b.y - a.y);
  const dong: (typeof m)[] = [];
  for (const o of m) {
    const d = dong[dong.length - 1];
    if (d && Math.abs(d[0].y - o.y) < Math.min(d[0].c, o.c) * 0.5) d.push(o);
    else dong.push([o]);
  }
  return dong.map((d) => {
    d.sort((a, b) => a.x - b.x);
    return d.reduce((s, o, i) => {
      if (!i) return o.s;
      const ho = o.x - (d[i - 1].x + d[i - 1].w);
      return s + (ho > o.c * 1.2 ? '\t' : ho > o.c * 0.12 ? ' ' : '') + o.s;
    }, '');
  }).join('\n');
}
