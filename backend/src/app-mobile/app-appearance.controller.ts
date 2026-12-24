import { activeMobileTiles, editableMobileCategories, MOBILE_DEFAULT_CATEGORIES, validManualTourLink } from '../common/mobile-appearance';
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, MaxLength, ValidateNested, ArrayMaxSize, Min, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';
import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import sharp from 'sharp';
import { xepHangAnh } from '../common/anh';
import { CurrentUser, Public, Roles, type AuthUser } from '../auth/auth.decorators';
import { Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TourCatalogService, type CatalogTour, type TourDay } from '../tours/tour-catalog.service';
import { StorageService } from '../storage/storage.service';

class ManualTour {
  @IsOptional() @IsString() @MaxLength(100) tourKey?: string;
  @IsOptional() @IsString() @MaxLength(1000) image?: string;
  @IsString() @MaxLength(250) name: string;
  @IsString() @MaxLength(80) code: string;
  @IsString() @MaxLength(1000) link: string;
  @IsBoolean() enabled: boolean;
}
class Tile {
  @IsString() @MaxLength(100) label: string;
  @IsInt() @Min(0) categoryId: number;
  @IsOptional() @IsString() @MaxLength(50) sourceMode?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ManualTour) tours?: ManualTour[];
  @IsString() @MaxLength(1000) image: string;
  @IsBoolean() enabled: boolean;
  @IsOptional() @IsDateString({ strict: true }) start?: string;
  @IsOptional() @IsDateString({ strict: true }) end?: string;
}
class Appearance {
  @IsString() @MaxLength(1000) logo: string;
  @IsBoolean() customCategories: boolean;
  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => Tile) categories: Tile[];
  @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => Tile) banners: Tile[];
}
const EMPTY: Appearance = { logo: '', customCategories: false, categories: [], banners: [] };
const KEY = 'mobile-appearance';
const IMAGE = /^[0-9a-f-]{36}\.png$/;
const validImage = (s: string) => !s || MOBILE_DEFAULT_CATEGORIES.some(t => t.image === s) || /^https:\/\/[^\s]+$/i.test(s) || /^\/app\/appearance\/images\/[0-9a-f-]{36}\.png$/.test(s);

@Controller()
export class AppAppearanceController {
  constructor(private prisma: PrismaService, private storage: StorageService, private config: ConfigService, private catalog: TourCatalogService) {}

  private async read(key: string): Promise<Appearance | null> {
    const row = await this.prisma.appSetting.findUnique({ where: { key } });
    return row ? JSON.parse(row.value) as Appearance : null;
  }

  @Roles(Role.ADMIN)
  @Get('mobile-appearance')
  async admin() {
    const rows = await this.prisma.appSetting.findMany({ where: { key: { in: [KEY, KEY + '-draft'] } } });
    const pubRow = rows.find((r) => r.key === KEY);
    const draftRow = rows.find((r) => r.key === KEY + '-draft');
    const published = pubRow ? (JSON.parse(pubRow.value) as Appearance) : EMPTY;
    const saved = draftRow ? (JSON.parse(draftRow.value) as Appearance) : published;
    const draft = { ...saved, customCategories: true, categories: editableMobileCategories(saved) };
    // Bản nháp đã lưu khác bản đang chạy trong app (giao diện hiện "Bản nháp chưa xuất bản").
    return { draft, published, changed: !!draftRow && draftRow.value !== pubRow?.value };
  }

  @Roles(Role.ADMIN)
  @Get('mobile-appearance/categories')
  async categories() {
    const base = (this.config.get<string>('TOUR_API_URL') || 'https://benthanhtourist.com/api/tour').replace(/\/$/, '');
    const res = await fetch(base + '/categories', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000), redirect: 'error' });
    if (!res.ok) throw new BadRequestException('Không tải được danh mục website');
    const body = await res.json() as { data: { hash: number; name: string }[] };
    return body.data.map(c => ({ id: Number(c.hash), name: c.name }));
  }

  @Roles(Role.ADMIN)
  @Get('mobile-appearance/tour-search')
  async searchTours(@Query('q') raw: string) {
    const q = typeof raw === 'string' ? raw.trim() : '';
    if (q.length < 2 || q.length > 1000) throw new BadRequestException('Nhập tên, mã hoặc link tour');
    if (/^https?:\/\//i.test(q) && !validManualTourLink(q)) throw new BadRequestException('Link tour phải thuộc benthanhtourist.com');
    const rows: (CatalogTour & { matchedDay?: TourDay })[] = validManualTourLink(q) ? await this.catalog.timTheoLinkMobile(q) : await this.catalog.tim(q, undefined, 20);
    return rows.map(tour => ({
      tourKey: tour.key, name: tour.name, code: tour.matchedDay?.code ?? tour.code ?? '',
      image: tour.image ?? '', link: '', enabled: true,
    }));
  }

  @Roles(Role.ADMIN)
  @Patch('mobile-appearance/:action')
  async save(@Param('action') action: string, @Body() dto: Appearance, @CurrentUser() me: AuthUser) {
    if (action !== 'draft' && action !== 'publish') throw new NotFoundException();
    if (!validImage(dto.logo)) throw new BadRequestException('Logo không hợp lệ');
    for (const tile of [...dto.categories, ...dto.banners]) {
      if (!tile.label.trim() || (action === 'publish' && tile.enabled && !tile.image) || !validImage(tile.image) || (tile.start && tile.end && tile.start > tile.end))
        throw new BadRequestException('Kiểm tra tên, ảnh và khoảng thời gian hiển thị');
      if (tile.sourceMode && !MOBILE_DEFAULT_CATEGORIES.some(t => t.sourceMode === tile.sourceMode))
        throw new BadRequestException('Danh mục gốc không hợp lệ');
      for (const tour of tile.tours ?? []) {
        if (!tour.name.trim() || (!tour.tourKey && (!tour.code.trim() || !validManualTourLink(tour.link))) || (tour.link && !validManualTourLink(tour.link)) || (tour.image && !validImage(tour.image)))
          throw new BadRequestException('Chọn tour từ kết quả tra cứu hoặc kiểm tra thông tin tour đã lưu');
      }
      if ([tile.start, tile.end].some(d => d && !/^\d{4}-\d{2}-\d{2}$/.test(d))) throw new BadRequestException('Ngày không hợp lệ');
    }
    const keys = action === 'publish' ? [KEY, KEY + '-draft'] : [KEY + '-draft'];
    await this.prisma.$transaction(keys.map(key => this.prisma.appSetting.upsert({
      where: { key }, create: { key, value: JSON.stringify(dto), updatedById: me.id },
      update: { value: JSON.stringify(dto), updatedById: me.id },
    })));
    return { ok: true };
  }

  @Public()
  @Get('app/appearance')
  async mobile() {
    const config = await this.read(KEY);
    if (!config) return EMPTY;
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const visible = (tiles: Tile[]) => activeMobileTiles(tiles, today).map(tile => ({
      ...tile, tours: tile.tours?.filter(tour => tour.enabled) ?? [],
    }));
    return { ...config, categories: visible(config.categories), banners: visible(config.banners) };
  }

  @Roles(Role.ADMIN)
  @Post('mobile-appearance/images')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Chọn ảnh');
    const data = await xepHangAnh(() => sharp(file.buffer, { limitInputPixels: 20_000_000 }).rotate().resize(1200, 800, { fit: 'inside', withoutEnlargement: true }).png().toBuffer()).catch(() => null);
    if (!data || data.length > 4 * 1024 * 1024) throw new BadRequestException('Ảnh không hợp lệ hoặc quá lớn');
    const name = randomUUID() + '.png';
    await this.storage.upload('mobile-appearance/' + name, data, 'image/png');
    return { image: '/app/appearance/images/' + name };
  }

  @Public()
  @Get('app/appearance/images/:name')
  async image(@Param('name') name: string, @Res() res: Response) {
    if (!IMAGE.test(name)) throw new NotFoundException();
    const data = await this.storage.doc('mobile-appearance/' + name, 4 * 1024 * 1024).catch(() => null);
    if (!data) throw new NotFoundException();
    res.set({ 'Content-Type': 'image/png', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable' });
    res.send(data);
  }
}
