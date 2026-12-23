import { BadGatewayException, BadRequestException, Controller, Get, Injectable, Logger, NotFoundException, Param, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Roles } from '../auth/auth.decorators';
import { Role } from '../generated/prisma/client';
import { MOBILE_DEFAULT_CATEGORIES } from '../common/mobile-appearance';
import { chuanTenDanhMuc, previewTour, previewTourDetail, type PreviewTour, type PreviewTourDetail } from '../common/mobile-preview';

const CACHE_MS = 5 * 60_000;

/**
 * Dữ liệu tour thật cho khung xem trước Mobile ở trang quản trị. Chỉ đọc API website (giống app gọi),
 * lưu tạm 5 phút. Không có đặt tour, chat hay gọi nhân viên: các nút đó bị khoá ở giao diện xem trước.
 */
@Injectable()
export class MobilePreviewService {
  private log = new Logger('MobilePreview');
  private cache = new Map<string, { at: number; data: unknown }>();
  constructor(private config: ConfigService) {}

  private get base() {
    return (this.config.get<string>('TOUR_API_URL') || 'https://benthanhtourist.com/api/tour').replace(/\/$/, '');
  }

  private async goi<T>(path: string): Promise<T> {
    const hit = this.cache.get(path);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data as T;
    try {
      const res = await fetch(this.base + path, { headers: { Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`mã ${res.status}`);
      const j = (await res.json()) as T & { error?: boolean };
      if (j.error) throw new Error('website báo lỗi');
      this.cache.set(path, { at: Date.now(), data: j });
      if (this.cache.size > 300) this.cache.delete(this.cache.keys().next().value!);
      return j;
    } catch (e) {
      if (hit) return hit.data as T;
      this.log.warn(`${path}: ${(e as Error).message}`);
      throw new BadGatewayException('Chưa tải được dữ liệu tour từ benthanhtourist.com, thử lại sau');
    }
  }

  async home(): Promise<{ hot: PreviewTour[]; upcoming: PreviewTour[] }> {
    const [hot, list] = await Promise.allSettled([
      this.goi<{ data: Record<string, unknown>[] }>('/hot'),
      this.goi<{ data: Record<string, unknown>[] }>('/list?page=1'),
    ]);
    if (hot.status === 'rejected' && list.status === 'rejected') throw hot.reason;
    return {
      hot: hot.status === 'fulfilled' ? (hot.value.data ?? []).map(previewTour) : [],
      upcoming: list.status === 'fulfilled' ? (list.value.data ?? []).map(previewTour) : [],
    };
  }

  async list(page: number) {
    const r = await this.goi<{ data: Record<string, unknown>[]; meta?: { last_page?: number } }>(`/list?page=${page}`);
    return { items: (r.data ?? []).map(previewTour), lastPage: Math.min(r.meta?.last_page ?? 1, 30) };
  }

  async category(categoryId: number, sourceMode: string, page: number) {
    let id = categoryId;
    if (!id && sourceMode) {
      const label = MOBILE_DEFAULT_CATEGORIES.find((c) => c.sourceMode === sourceMode)?.label;
      if (!label) throw new BadRequestException('Danh mục gốc không hợp lệ');
      const cats = (await this.goi<{ data: { hash: number; name: string }[] }>('/categories')).data ?? [];
      id = Number(cats.find((c) => chuanTenDanhMuc(c.name) === chuanTenDanhMuc(label))?.hash) || 0;
    }
    if (!id) return { items: [] as PreviewTour[], lastPage: 1 };
    const r = await this.goi<{ data: Record<string, unknown>[]; meta?: { last_page?: number } }>(`/category?category_id=${id}&page=${page}`);
    return { items: (r.data ?? []).map(previewTour), lastPage: Math.min(r.meta?.last_page ?? 1, 30) };
  }

  async tour(key: string): Promise<PreviewTourDetail> {
    const r = await this.goi<{ data?: Record<string, unknown> }>(`/item?tour_key=${encodeURIComponent(key)}`);
    if (!r.data?.id) throw new NotFoundException('Không tìm thấy tour');
    return previewTourDetail(r.data);
  }
}

const trang = (raw: unknown) => Math.min(Math.max(Number.parseInt(String(raw ?? '1'), 10) || 1, 1), 30);

@Controller('mobile-appearance/preview')
export class MobilePreviewController {
  constructor(private preview: MobilePreviewService) {}

  @Roles(Role.ADMIN)
  @Get('home')
  home() {
    return this.preview.home();
  }

  @Roles(Role.ADMIN)
  @Get('list')
  list(@Query('page') page?: string) {
    return this.preview.list(trang(page));
  }

  @Roles(Role.ADMIN)
  @Get('category')
  category(@Query('categoryId') categoryId?: string, @Query('sourceMode') sourceMode?: string, @Query('page') page?: string) {
    const id = Number.parseInt(String(categoryId ?? '0'), 10);
    return this.preview.category(Number.isSafeInteger(id) && id > 0 ? id : 0, typeof sourceMode === 'string' ? sourceMode.slice(0, 50) : '', trang(page));
  }

  @Roles(Role.ADMIN)
  @Get('tour/:key')
  tour(@Param('key') key: string) {
    if (!/^[\w.-]{1,100}$/.test(key)) throw new BadRequestException('Mã tour không hợp lệ');
    return this.preview.tour(key);
  }
}
