import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'fs/promises';
import { dirname } from 'path';
import { duongDanTrongThuMuc } from '../common/attachments';

/**
 * Nơi lưu ảnh/PDF. Hai chế độ, chọn bằng biến môi trường:
 * - `STORAGE_DIR` (thư mục trên ổ đĩa server): ưu tiên, dùng khi tự chạy trên VPS. Nhớ gắn volume vào thư mục này
 *   và sao lưu cùng database.
 * - Supabase Storage qua REST (SUPABASE_URL, SUPABASE_BUCKET, SUPABASE_SECRET_KEY): bucket phải để riêng tư,
 *   ảnh chat có thể chứa giấy tờ của khách. Khoá chỉ nằm ở backend.
 * Cả hai đều chỉ lưu đường dẫn tương đối (`2026-11/<uuid>.jpg`), nên đổi chế độ không phải sửa database
 * (nhưng file cũ phải được chép sang nơi mới).
 */
@Injectable()
export class StorageService {
  private log = new Logger(StorageService.name);

  constructor(private config: ConfigService) {}

  private get thuMuc() {
    return (this.config.get<string>('STORAGE_DIR') ?? '').trim();
  }
  /** Đang lưu trên ổ đĩa server (khác Supabase: file được backend phát trực tiếp, không chuyển hướng). */
  get laODia() {
    return !!this.thuMuc;
  }
  private get url() {
    return (this.config.get<string>('SUPABASE_URL') ?? '').replace(/\/+$/, '');
  }
  private get bucket() {
    return this.config.get<string>('SUPABASE_BUCKET') ?? '';
  }
  private get headers() {
    const key = this.config.get<string>('SUPABASE_SECRET_KEY') ?? '';
    return { apikey: key, Authorization: `Bearer ${key}` };
  }

  daCauHinh() {
    return this.laODia || !!(this.url && this.bucket && this.config.get<string>('SUPABASE_SECRET_KEY'));
  }

  /** Đọc tài sản do server tạo; giới hạn kích thước trước khi đưa vào bộ nhớ. */
  async doc(path: string, maxBytes: number): Promise<Buffer> {
    this.bat();
    if (this.laODia) {
      const f = duongDanTrongThuMuc(this.thuMuc, path);
      if (!f || (await stat(f)).size > maxBytes) throw new ServiceUnavailableException('Không đọc được file');
      return readFile(f);
    }
    const res = await fetch(`${this.url}/storage/v1/object/authenticated/${this.bucket}/${path}`, {
      headers: this.headers, signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok || !res.body) throw new ServiceUnavailableException('Không đọc được file');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > maxBytes) throw new ServiceUnavailableException('File vượt giới hạn');
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  private bat() {
    if (!this.daCauHinh()) throw new ServiceUnavailableException('Chưa cấu hình nơi lưu file, tạm thời chưa gửi được ảnh hoặc file');
  }

  async upload(path: string, data: Buffer, contentType: string): Promise<void> {
    this.bat();
    if (this.laODia) return this.ghiODia(path, data);
    let res: Response;
    try {
      res = await fetch(`${this.url}/storage/v1/object/${this.bucket}/${path}`, {
        method: 'POST',
        headers: { ...this.headers, 'content-type': contentType, 'cache-control': 'private, max-age=3600' },
        body: new Uint8Array(data),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) {
      this.log.warn(`Không tải lên được Storage: ${(e as Error).name}`);
      throw new ServiceUnavailableException('Không lưu được file, bạn thử lại sau ít phút nhé');
    }
    if (!res.ok) {
      this.log.warn(`Storage trả ${res.status} khi tải lên`);
      throw new ServiceUnavailableException('Không lưu được file, bạn thử lại sau ít phút nhé');
    }
  }

  /** Ghi vào file tạm rồi đổi tên: đang ghi dở mà server tắt thì không để lại file hỏng với tên thật. */
  private async ghiODia(path: string, data: Buffer) {
    const dich = duongDanTrongThuMuc(this.thuMuc, path);
    if (!dich) throw new ServiceUnavailableException('Không lưu được file, bạn thử lại sau ít phút nhé');
    const tam = `${dich}.${randomUUID()}.tmp`;
    try {
      await mkdir(dirname(dich), { recursive: true });
      await writeFile(tam, data, { mode: 0o640 });
      await rename(tam, dich);
    } catch (e) {
      await unlink(tam).catch(() => undefined);
      this.log.error(`Không ghi được file vào ${this.thuMuc}: ${(e as Error).message}`);
      throw new ServiceUnavailableException('Không lưu được file, bạn thử lại sau ít phút nhé');
    }
  }

  /** Xoá một file (khi xoá hội thoại). Không ném lỗi: file mồ côi còn hơn làm hỏng việc xoá hội thoại. */
  async xoa(path: string): Promise<void> {
    try {
      if (this.laODia) {
        const f = duongDanTrongThuMuc(this.thuMuc, path);
        if (f) await unlink(f);
        return;
      }
      if (!this.daCauHinh()) return;
      await fetch(`${this.url}/storage/v1/object/${this.bucket}/${path}`, { method: 'DELETE', headers: this.headers, signal: AbortSignal.timeout(10_000) });
    } catch (e) {
      this.log.warn(`Không xoá được file ${path}: ${(e as Error).message}`);
    }
  }

  /** Chế độ ổ đĩa: thư mục gốc (tuyệt đối) và đường dẫn tương đối của file nếu tồn tại, ngược lại null. */
  async tepODia(path: string): Promise<{ root: string; rel: string } | null> {
    if (!this.laODia) return null;
    const f = duongDanTrongThuMuc(this.thuMuc, path);
    if (!f) return null;
    try {
      return (await stat(f)).isFile() ? { root: this.thuMuc, rel: path } : null;
    } catch {
      return null;
    }
  }

  /** Link tải trực tiếp từ Supabase, sống ngắn (mặc định 60 giây), chỉ để backend chuyển hướng ngay. */
  async linkTam(path: string, giay = 60): Promise<string | null> {
    this.bat();
    try {
      const res = await fetch(`${this.url}/storage/v1/object/sign/${this.bucket}/${path}`, {
        method: 'POST',
        headers: { ...this.headers, 'content-type': 'application/json' },
        body: JSON.stringify({ expiresIn: giay }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return null;
      const { signedURL } = (await res.json()) as { signedURL?: string };
      return signedURL ? `${this.url}/storage/v1${signedURL}` : null;
    } catch {
      return null;
    }
  }
}
