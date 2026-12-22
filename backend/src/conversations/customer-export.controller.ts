import { BadRequestException, Body, Controller, Get, Header, Headers, HttpCode, Logger, ForbiddenException, Post, Query, Req, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsArray, ArrayMaxSize, ArrayMinSize, IsString, IsOptional, IsUUID, IsInt, Min, Max, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { AuthUser, CurrentUser, Public, Roles } from '../auth/auth.decorators';
import { Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { allowCustomerExport, CustomerExportKey, exportKeyActive, hashExportKey, normalizeExportIp, validExportIps } from '../common/customer-export-key';
import { saveCustomerPhone } from '../common/customer-phone-store';

const KEY = 'external-customer-export';
class CreateKeyDto {
  @IsString() @MaxLength(100) label: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(365) days?: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(64, { each: true }) ips: string[];
}
class ScanDto {
  @IsOptional() @IsUUID() cursor?: string;
}
class ExportQuery {
  @IsOptional() @IsUUID() cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

@Controller()
export class CustomerExportController {
  private readonly log = new Logger('CustomerExport');
  constructor(private prisma: PrismaService, private realtime: RealtimeGateway) {}

  private async read(): Promise<CustomerExportKey | null> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: KEY }, select: { value: true } });
    return row ? JSON.parse(row.value) as CustomerExportKey : null;
  }

  private requireHttps(req: Request) {
    if (process.env.NODE_ENV === 'production' && !req.secure) throw new ForbiddenException('API yêu cầu kết nối HTTPS');
  }

  @Roles(Role.ADMIN)
  @Get('customer-export/settings')
  @Header('Cache-Control', 'no-store, private')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Referrer-Policy', 'no-referrer')
  async settings() {
    const config = await this.read();
    if (!config) return { enabled: false, label: '', ips: [], createdAt: null, expiresAt: null };
    const { hash: _, ...publicConfig } = config;
    return { ...publicConfig, enabled: exportKeyActive(config) };
  }

  @Roles(Role.ADMIN)
  @Post('customer-export/key')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store, private')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Referrer-Policy', 'no-referrer')
  async createKey(@CurrentUser() me: AuthUser, @Body() dto: CreateKeyDto, @Req() req: Request) {
    this.requireHttps(req);
    const ips = [...new Set(dto.ips.map(normalizeExportIp))];
    if (!dto.label.trim() || !validExportIps(ips)) throw new BadRequestException('Nhập tên hệ thống và IP máy chủ hợp lệ');
    const key = 'btt_customer_' + randomBytes(32).toString('hex');
    const config: CustomerExportKey = { label: dto.label.trim(), hash: hashExportKey(key), ips, enabled: true, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + (dto.days ?? 90) * 86400_000).toISOString() };
    const value = JSON.stringify(config);
    await this.prisma.appSetting.upsert({
      where: { key: KEY }, create: { key: KEY, value, updatedById: me.id },
      update: { value, updatedById: me.id },
    });
    return { apiKey: key, expiresAt: config.expiresAt };
  }

  @Roles(Role.ADMIN)
  @Post('customer-export/revoke')
  @HttpCode(200)
  async revoke(@CurrentUser() me: AuthUser) {
    const config = await this.read();
    if (config) await this.prisma.appSetting.updateMany({ where: { key: KEY }, data: { value: JSON.stringify({ ...config, hash: '', enabled: false }), updatedById: me.id } });
    return { enabled: false };
  }

  /** Quét tin cũ theo từng lô, bắt đầu từ tin mới nhất. Chỉ điền khách chưa có số. */
  @Roles(Role.ADMIN)
  @Post('customer-export/scan')
  @HttpCode(200)
  async scan(@Body() dto: ScanDto) {
    const count = 200;
    const cursor = dto.cursor ? await this.prisma.message.findUnique({ where: { id: dto.cursor }, select: { id: true, createdAt: true } }) : null;
    if (dto.cursor && !cursor) throw new BadRequestException('Mốc quét không còn tồn tại, vui lòng quét lại');
    const rows = await this.prisma.message.findMany({
      where: {
        senderType: 'CUSTOMER', internal: false, isAvailable: true,
        conversation: { customer: { phone: null } },
        AND: [
          { OR: [{ text: { contains: '0' } }, { text: { contains: '84' } }, { text: { contains: '+' } }] },
          ...(cursor ? [{ OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] }] : []),
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: count + 1,
      select: { id: true, text: true, conversation: { select: { customerId: true } } },
    });
    let saved = 0;
    for (const row of rows.slice(0, count)) {
      if (await saveCustomerPhone(this.prisma, this.realtime, row.conversation.customerId, row.text)) saved++;
    }
    return { scanned: Math.min(count, rows.length), saved, nextCursor: rows.length > count ? rows[count - 1].id : null };
  }

  /** Chỉ đọc, API key riêng và IP máy chủ đối tác. Không trả tin nhắn hay thông tin định danh kênh. */
  @Public()
  @Get('external/customers')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store, private')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Referrer-Policy', 'no-referrer')
  async customers(@Headers('authorization') authorization: string | undefined, @Req() req: Request, @Query() q: ExportQuery) {
    this.requireHttps(req);
    const config = await this.read();
    if (!allowCustomerExport(config, authorization, req.ip ?? '')) {
      this.log.warn('External customer export: access denied');
      throw new UnauthorizedException('Không có quyền truy cập API');
    }
    const limit = q.limit ?? 100;
    const rows = await this.prisma.customer.findMany({
      where: { phone: { not: null }, ...(q.cursor ? { id: { gt: q.cursor } } : {}) },
      orderBy: { id: 'asc' }, take: limit + 1,
      select: { id: true, name: true, phone: true, phoneVerified: true, updatedAt: true, identities: { select: { channel: true } } },
    });
    const items = rows.slice(0, limit).map(({ identities, ...customer }) => ({ ...customer, channels: [...new Set(identities.map(i => i.channel))] }));
    this.log.log('External customer export: ' + items.length + ' records');
    return { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null };
  }
}
