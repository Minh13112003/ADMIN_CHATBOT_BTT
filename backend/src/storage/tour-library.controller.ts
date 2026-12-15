import {
  BadRequestException, Body, Controller, Get, NotFoundException, Param,
  Post, Query, Res, ServiceUnavailableException, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { createHash } from 'node:crypto';
import type { Response } from 'express';
import { Public, Roles } from '../auth/auth.decorators';
import { GIOI_HAN_TEP_TOI_DA, kiemLinkTep, kyLinkTep, tenTepAnToan } from '../common/attachments';
import { PrismaService } from '../prisma/prisma.service';
import { AttachmentsService, HAN_LINK_KHACH_GIAY } from './attachments.service';
import { StorageService } from './storage.service';
import { Prisma } from '../generated/prisma/client';

const PREFIX = 'tour-library:';
type LibraryFile = {
  id: string;
  name: string;
  folder: string;
  type: string;
  size: number;
  path: string;
  createdAt: string;
};

const publicInfo = ({ id, name, folder, type, size, createdAt }: LibraryFile) =>
  ({ id, name, folder, type, size, createdAt });

@Roles('ADMIN', 'DEPT_ADMIN', 'SALE', 'DIGITAL')
@Controller('tour-library')
export class TourLibraryController {
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private attachments: AttachmentsService,
    private config: ConfigService,
  ) {}

  @Get()
  async list() {
    const rows = await this.prisma.appSetting.findMany({
      where: { key: { startsWith: PREFIX } },
      select: { value: true },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(({ value }) => publicInfo(JSON.parse(value) as LibraryFile));
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: GIOI_HAN_TEP_TOI_DA } }))
  async upload(@UploadedFile() file: Express.Multer.File | undefined, @Body('folder') folder: unknown) {
    if (!file?.buffer.length) throw new BadRequestException('Hãy chọn tệp cần tải lên.');
    const parts = typeof folder === 'string' ? folder.split('/').map((part) => part.trim()).filter(Boolean) : [];
    if (!parts.length || parts.length > 5 || parts.some((part) => part.length > 60 || /^(\.|\.\.)$|[\u0000-\u001f\\]/u.test(part))) {
      throw new BadRequestException('Nhập tên thư mục hợp lệ, tối đa 5 cấp và 60 ký tự mỗi cấp.');
    }
    if (!this.storage.laODia) throw new ServiceUnavailableException('Kho tài liệu cần ổ đĩa lưu trữ trên máy chủ.');

    const mp4 = file.buffer.length >= 16 && file.buffer.toString('ascii', 4, 8) === 'ftyp'
      && /^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash|MSNV)$/.test(file.buffer.toString('ascii', 8, 12));
    const prepared = mp4
      ? { data: file.buffer, type: 'video/mp4', ext: 'mp4', name: tenTepAnToan(file.originalname, 'mp4') }
      : await this.attachments.chuanBi(file);
    const hash = createHash('sha256').update(prepared.data).digest('hex');
    const path = `tour-library/${hash}.${prepared.ext}`;
    if (!(await this.storage.tepODia(path))) await this.storage.upload(path, prepared.data, prepared.type);

    const folderName = parts.join(' / ');
    const key = PREFIX + createHash('sha256').update(JSON.stringify([folderName, prepared.name, path])).digest('hex');
    // Gửi lại cùng một tệp vào cùng thư mục trả về bản ghi cũ, giữ nguyên link đã chia sẻ.
    const entry: LibraryFile = {
      id: key.slice(PREFIX.length), name: prepared.name, folder: folderName,
      type: prepared.type, size: prepared.data.length, path, createdAt: new Date().toISOString(),
    };
    try {
      const row = await this.prisma.appSetting.upsert({
        where: { key }, update: {}, create: { key, value: JSON.stringify(entry) },
        select: { value: true },
      });
      return publicInfo(JSON.parse(row.value) as LibraryFile);
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      return publicInfo(await this.find(entry.id));
    }
  }

  @Get(':id/content')
  async content(@Param('id') id: string, @Query('download') download: string | undefined, @Res() res: Response) {
    return this.send(await this.find(id), res, download === '1');
  }

  @Post(':id/share')
  async share(@Param('id') id: string) {
    await this.find(id);
    const exp = Math.floor(Date.now() / 1000) + HAN_LINK_KHACH_GIAY;
    const query = kyLinkTep(this.config.getOrThrow<string>('JWT_SECRET'), PREFIX + id, exp).split('?')[1];
    const origin = this.config.getOrThrow<string>('FRONTEND_URL').split(',')[0].trim().replace(/\/$/, '');
    return { url: `${origin}/api/v1/tour-library/shared/${id}?${query}` };
  }

  @Public()
  @Get('shared/:id')
  async shared(@Param('id') id: string, @Query('exp') exp: string | undefined, @Query('sig') sig: string | undefined, @Res() res: Response) {
    if (!kiemLinkTep(this.config.getOrThrow<string>('JWT_SECRET'), PREFIX + id, exp, sig, Math.floor(Date.now() / 1000))) {
      throw new NotFoundException('Link đã hết hạn hoặc không đúng.');
    }
    return this.send(await this.find(id), res, true);
  }

  private async find(id: string): Promise<LibraryFile> {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new NotFoundException('Không tìm thấy tệp.');
    const row = await this.prisma.appSetting.findUnique({
      where: { key: PREFIX + id }, select: { value: true },
    });
    if (!row) throw new NotFoundException('Không tìm thấy tệp.');
    return JSON.parse(row.value) as LibraryFile;
  }

  private async send(file: LibraryFile, res: Response, download: boolean) {
    const stored = await this.storage.tepODia(file.path);
    if (!stored) throw new NotFoundException('Không tìm thấy tệp.');
    res.set({
      'Content-Type': file.type,
      'Content-Disposition': (download ? 'attachment' : 'inline') + "; filename*=UTF-8''" + encodeURIComponent(file.name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16)),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    return res.sendFile(stored.rel, { root: stored.root });
  }
}
