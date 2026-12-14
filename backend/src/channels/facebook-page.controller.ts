import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Roles } from '../auth/auth.decorators';
import { Role } from '../generated/prisma/client';
import { FacebookPageService } from './facebook-page.service';

class ChuDto {
  @IsString() @IsNotEmpty({ message: 'Nội dung đang trống' }) @MaxLength(2000, { message: 'Tối đa 2.000 ký tự' })
  message!: string;
}

class AnDto {
  @IsBoolean()
  hidden!: boolean;
}

/**
 * Bài viết và bình luận Trang Facebook. Sale, admin, admin phòng xem và trả lời bình luận (Digital không);
 * xoá bình luận chỉ admin và admin phòng. Không đăng bài từ đây (chủ dự án chốt 2026-12-14).
 */
@Controller('facebook-page')
export class FacebookPageController {
  constructor(private trang: FacebookPageService) {}

  @Get('posts')
  baiViet(@Query('after') after?: string) {
    return this.trang.baiViet(after);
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
