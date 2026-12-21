import { BadRequestException, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { khoangNgayVN } from '../common/facebook';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Role } from '../generated/prisma/client';
import { AuthUser, CurrentUser, Roles } from '../auth/auth.decorators';
import { TourInterestService, type Bo } from './tour-interest.service';

class KyQuery {
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  /** Số ngày gần đây; không gửi = từ trước đến nay. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(3650) days?: number;
  @IsOptional() @IsIn(['WEB', 'APP', 'ZALO', 'FACEBOOK']) channel?: string;
}

class RankingQuery extends KyQuery {
  @IsOptional() @IsIn(['tour', 'place']) view?: 'tour' | 'place';
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
  /** Chỉ tour mới xuất hiện trong 30 ngày qua. */
  @IsOptional() @Transform(({ value }) => value === '1' || value === 'true' || value === true) @IsBoolean() moi?: boolean;
  /** Bảng tour chi tiết: theo số khách quan tâm, doanh thu, hoặc số đơn đã chốt. */
  @IsOptional() @IsIn(['askers', 'revenue', 'closed']) sort?: 'askers' | 'revenue' | 'closed';
}

class KeyQuery extends KyQuery {
  @IsString() @MaxLength(300) key: string;
}

const ky = (q: KyQuery): Bo => {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const from = q.from ?? (q.days ? new Date(Date.parse(today) - (q.days - 1) * 86_400_000).toISOString().slice(0, 10) : undefined);
  const range = khoangNgayVN(from, q.to ?? (from ? today : undefined));
  if (typeof range === 'string') throw new BadRequestException(range);
  return { tu: range.tu ?? undefined, den: range.den ? new Date(range.den.getTime() + 1) : undefined, kenh: q.channel };
};

/** Nhu cầu tour: admin toàn quyền, admin phòng và Digital, mỗi người chỉ trong phạm vi phòng của mình. */
@Roles(Role.ADMIN, Role.DEPT_ADMIN, Role.DIGITAL)
@Controller('tour-interest')
export class TourInterestController {
  constructor(private svc: TourInterestService) {}

  @Get()
  ranking(@CurrentUser() me: AuthUser, @Query() q: RankingQuery) {
    return this.svc.ranking(me, { view: q.view ?? 'tour', search: q.search, take: q.take ?? 10, skip: q.skip ?? 0, moi: q.moi, sort: q.sort, ...ky(q) });
  }

  /** Hộp "Thống kê tour". `key` là tên tour bỏ dấu (trường `key` của bảng xếp hạng). */
  @Get('detail')
  detail(@CurrentUser() me: AuthUser, @Query() q: KeyQuery) {
    return this.svc.detail(me, q.key, ky(q));
  }

  @Get('askers')
  askers(@CurrentUser() me: AuthUser, @Query() q: KeyQuery) {
    return this.svc.askers(me, q.key, ky(q));
  }

  /** Hộp "Xem thống kê" của một địa điểm: các tin nhắn đã được tính. `key` là tên địa điểm bỏ dấu. */
  @Get('place-messages')
  placeMessages(@CurrentUser() me: AuthUser, @Query() q: KeyQuery) {
    return this.svc.placeMessages(me, q.key, ky(q));
  }

  /** Admin bấm "Quét tin nhắn cũ": nhận địa điểm trong mọi tin khách đã có, theo đúng ngày của từng tin. */
  @Roles(Role.ADMIN)
  @Post('rescan')
  @HttpCode(200)
  rescan() {
    return this.svc.quetTatCa();
  }
}
