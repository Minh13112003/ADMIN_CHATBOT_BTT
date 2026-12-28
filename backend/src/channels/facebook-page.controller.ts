import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsBoolean, IsIn, IsISO8601, IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';
import { Roles } from '../auth/auth.decorators';
import { DANG_BAI_BAT, type KySoLieu } from '../common/facebook';
import { Role } from '../generated/prisma/client';
import { FacebookPageService } from './facebook-page.service';

class BaiDto {
  @IsOptional() @IsString() @MaxLength(10_000, { message: 'Nội dung tối đa 10.000 ký tự' })
  message?: string;

  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'Link phải bắt đầu bằng http:// hoặc https://' })
  link?: string;

  @IsOptional() @IsISO8601({}, { message: 'Giờ hẹn đăng không hợp lệ' })
  scheduledAt?: string;
}

class SuaBaiDto {
  @IsString() @IsNotEmpty({ message: 'Nội dung đang trống' }) @MaxLength(10_000, { message: 'Nội dung tối đa 10.000 ký tự' })
  message!: string;
}

class ChuDto {
  @IsString() @IsNotEmpty({ message: 'Nội dung đang trống' }) @MaxLength(2000, { message: 'Tối đa 2.000 ký tự' })
  message!: string;
}

class AnDto {
  @IsBoolean()
  hidden!: boolean;
}

class KyDto {
  @IsOptional() @IsIn(['week', 'days_28'], { message: 'Kỳ số liệu không hợp lệ' })
  period?: KySoLieu;
}

function canDangBai() {
  if (!DANG_BAI_BAT) throw new ForbiddenException('Chức năng đăng, sửa, xoá bài viết đang tắt.');
}

/**
 * Bài viết và bình luận Trang Facebook. Sale, admin, admin phòng xem và trả lời bình luận (Digital không);
 * số liệu, đăng / sửa / xoá bài và xoá bình luận chỉ admin và admin phòng (đăng / sửa / xoá bài đang tắt, xem `DANG_BAI_BAT`).
 */
@Controller('facebook-page')
export class FacebookPageController {
  constructor(private trang: FacebookPageService) {}

  @Get('posts')
  baiViet(@Query('after') after?: string) {
    return this.trang.baiViet(after);
  }

  @Roles(Role.ADMIN, Role.DEPT_ADMIN)
  @Get('scheduled')
  baiHenDang() {
    canDangBai();
    return this.trang.baiHenDang();
  }

  @Roles(Role.ADMIN, Role.DEPT_ADMIN)
  @Post('posts')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  dang(@Body() dto: BaiDto, @UploadedFile() anh?: { buffer: Buffer; originalname?: string }) {
    canDangBai();
    return this.trang.dang(dto, anh);
  }

  @Roles(Role.ADMIN, Role.DEPT_ADMIN)
  @Patch('posts/:id')
  sua(@Param('id') id: string, @Body() dto: SuaBaiDto) {
    canDangBai();
    return this.trang.suaBai(id, dto.message.trim());
  }

  @Roles(Role.ADMIN, Role.DEPT_ADMIN)
  @Delete('posts/:id')
  xoaBai(@Param('id') id: string) {
    canDangBai();
    return this.trang.xoa(id);
  }

  @Roles(Role.ADMIN, Role.DEPT_ADMIN)
  @Get('insights')
  soLieuTrang(@Query() q: KyDto) {
    return this.trang.soLieuTrang(q.period ?? 'days_28');
  }

  @Roles(Role.ADMIN, Role.DEPT_ADMIN)
  @Get('posts/:id/insights')
  soLieuBai(@Param('id') id: string) {
    return this.trang.soLieuBai(id);
  }

  @Get('posts/:id/comments')
  binhLuan(@Param('id') id: string, @Query('after') after?: string) {
    return this.trang.binhLuan(id, after);
  }

  @Post('comments/:id/reply')
  @HttpCode(200)
  traLoi(@Param('id') id: string, @Body() dto: ChuDto) {
    return this.trang.traLoi(id, dto.message.trim());
  }

  @Post('comments/:id/private-reply')
  @HttpCode(200)
  nhanRieng(@Param('id') id: string, @Body() dto: ChuDto) {
    return this.trang.nhanRieng(id, dto.message.trim());
  }

  @Patch('comments/:id')
  an(@Param('id') id: string, @Body() dto: AnDto) {
    return this.trang.an(id, dto.hidden);
  }

  @Roles(Role.ADMIN, Role.DEPT_ADMIN)
  @Delete('comments/:id')
  xoaBinhLuan(@Param('id') id: string) {
    return this.trang.xoa(id);
  }
}
