import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { ANH_TOI_DA_DIEM_ANH, xepHangAnh } from '../common/anh';
import { duongDanLuuTru, kyLinkTep, loiTep, nhanRaLoaiTep, tenTepAnToan } from '../common/attachments';
import { ANH_BAI_TOI_DA_BYTE, duongDanAnhBai } from '../common/bai-viet-zalo';
import { StorageService } from './storage.service';

export type TepDaLuu = { path: string; type: string; name: string; size: number };
/** `linkGif`: đường dẫn công khai có chữ ký (chỉ sticker) để Zalo tự tải GIF bằng `url`. */
export type TepChuanBi = { data: Buffer; type: string; ext: string; name: string; anh: boolean; linkGif?: string; zaloStickerId?: string };
export type TepTraVe = { url: string; type: string; name: string; size: number };

const CANH_DAI_TOI_DA = 1600;

/**
 * Đổi ảnh sang JPEG (xoay theo EXIF, bỏ EXIF, nền trong suốt thành trắng) và nén dần tới khi không quá `toiDa` byte.
 * Nén mức thấp nhất vẫn quá thì trả null. Ảnh hỏng thì ném lỗi của sharp.
 */
export function nenJpeg(buffer: Buffer, toiDa: number): Promise<Buffer | null> {
  return xepHangAnh(() => nenJpegNgay(buffer, toiDa));
}
async function nenJpegNgay(buffer: Buffer, toiDa: number): Promise<Buffer | null> {
  for (const [canh, q] of [[1600, 82], [1600, 70], [1280, 70], [1024, 65], [800, 60]] as const) {
    const data = await sharp(buffer, { limitInputPixels: ANH_TOI_DA_DIEM_ANH })
      .rotate()
      .resize({ width: canh, height: canh, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: q, mozjpeg: true })
      .toBuffer();
    if (data.length <= toiDa) return data;
  }
  return null;
}
const HAN_LINK_NHAN_VIEN_GIAY = 12 * 3600;
export const HAN_LINK_KHACH_GIAY = 7 * 24 * 3600;

@Injectable()
export class AttachmentsService {
  constructor(private storage: StorageService, private config: ConfigService) {}

  /** Xoá file khỏi nơi lưu (không ném lỗi). */
  xoaTep(path: string) {
    return this.storage.xoa(path);
  }

  /**
   * Kiểm tra theo nội dung file, thu nhỏ ảnh (cạnh dài tối đa 1600 px, xoay đúng chiều, bỏ EXIF gồm cả vị trí chụp)
   * rồi lưu vào Storage. Gọi SAU khi đã qua các kiểm tra khác để không lưu file rồi mới báo lỗi.
   */
  async luu(file: { buffer: Buffer; originalname?: string }, tuy: { choGif?: boolean; pdfToiDa?: number } = {}): Promise<TepDaLuu> {
    return this.luuDaChuanBi(await this.chuanBi(file, tuy));
  }

  /** Lưu file đã qua `chuanBi` (dùng khi cần gửi đúng bản đã thu nhỏ sang nơi khác, ví dụ Zalo, trước khi lưu). */
  async luuDaChuanBi(cb: TepChuanBi): Promise<TepDaLuu> {
    const path = duongDanLuuTru(randomUUID(), cb.ext, new Date());
    await this.storage.upload(path, cb.data, cb.type);
    return { path, type: cb.type, name: cb.name, size: cb.data.length };
  }

  /** Kiểm tra theo nội dung và thu nhỏ ảnh, chưa lưu. */
  async chuanBi(file: { buffer: Buffer; originalname?: string }, tuy: { choGif?: boolean; pdfToiDa?: number } = {}): Promise<TepChuanBi> {
    const loi = loiTep(file.buffer, tuy.choGif, tuy.pdfToiDa);
    if (loi) throw new BadRequestException(loi);
    const loai = nhanRaLoaiTep(file.buffer)!;
    let data = file.buffer;
    // GIF (sticker, ảnh động Zalo) giữ nguyên: thường nhỏ, và thu nhỏ có thể làm mất chuyển động.
    if (loai.anh && loai.ext !== 'gif') {
      try {
        // `animated`: WebP động (sticker Zalo) giữ đủ khung hình, không chỉ khung đầu.
        data = await xepHangAnh(() => sharp(file.buffer, { limitInputPixels: ANH_TOI_DA_DIEM_ANH, animated: loai.ext === 'webp' })
          .rotate()
          .resize({ width: CANH_DAI_TOI_DA, height: CANH_DAI_TOI_DA, fit: 'inside', withoutEnlargement: true })
          .toFormat(loai.ext === 'jpg' ? 'jpeg' : loai.ext, loai.ext === 'png' ? { compressionLevel: 9 } : { quality: 82 })
          .toBuffer());
      } catch (e) {
        if (/pixel limit/i.test((e as Error).message)) throw new BadRequestException('Ảnh quá lớn (trên 50 triệu điểm ảnh). Bạn chụp màn hình hoặc gửi ảnh nhỏ hơn nhé');
        throw new BadRequestException('Không đọc được ảnh này, bạn thử ảnh khác nhé');
      }
    }
    return { data, type: loai.type, ext: loai.ext, name: tenTepAnToan(file.originalname, loai.ext), anh: loai.anh };
  }

  /**
   * Ảnh cho bài viết Zalo (2026-12-09). Zalo không có API tải ảnh bài viết, chỉ nhận link công khai, nên ảnh lưu ở đây
   * và phát qua `GET /public/article-images/:ten`. Luôn đổi sang JPEG (bỏ EXIF, không phát được SVG/HTML), ép dưới 1 MB
   * theo giới hạn ảnh bài viết của Zalo. Trả tên file (uuid.jpg).
   */
  async luuAnhBai(file: { buffer: Buffer }): Promise<string> {
    const loi = loiTep(file.buffer, true);
    if (loi) throw new BadRequestException(loi);
    if (!nhanRaLoaiTep(file.buffer)?.anh) throw new BadRequestException('Chỉ tải lên được ảnh');
    let data: Buffer | null;
    try {
      data = await nenJpeg(file.buffer, ANH_BAI_TOI_DA_BYTE);
    } catch {
      throw new BadRequestException('Không đọc được ảnh này, bạn thử ảnh khác nhé');
    }
    if (!data) throw new BadRequestException('Ảnh quá lớn, Zalo chỉ nhận ảnh bài viết dưới 1 MB');
    const ten = `${randomUUID()}.jpg`;
    await this.storage.upload(duongDanAnhBai(ten), data, 'image/jpeg');
    return ten;
  }

  /** Đọc lại ảnh đã lưu (ảnh của mẫu quảng cáo) để gửi tiếp sang Zalo / Facebook. */
  async docAnh(path: string, type: string, name: string): Promise<TepChuanBi> {
    const data = await this.storage.doc(path, 15 * 1024 * 1024);
    const ext = type === 'image/jpeg' ? 'jpg' : type.replace('image/', '');
    return { data, type, ext, name, anh: true };
  }

  /** Link xem có hạn cho một tin. Đường dẫn tương đối: nơi nhận tự thêm địa chỉ máy chủ. */
  link(messageId: string, giay = HAN_LINK_NHAN_VIEN_GIAY): string {
    return kyLinkTep(this.config.getOrThrow<string>('JWT_SECRET'), messageId, Math.floor(Date.now() / 1000) + giay);
  }

  /** Biến các cột đính kèm của tin thành `attachment` gửi ra ngoài, ẩn đường dẫn lưu trữ. */
  dinhKem(m: { id: string; attachmentPath: string | null; attachmentType: string | null; attachmentName: string | null; attachmentSize: number | null }, giay?: number): TepTraVe | null {
    if (!m.attachmentPath || !m.attachmentType) return null;
    return { url: this.link(m.id, giay), type: m.attachmentType, name: m.attachmentName ?? 'tep', size: m.attachmentSize ?? 0 };
  }
}
