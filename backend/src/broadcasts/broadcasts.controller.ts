import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser } from '../auth/auth.decorators';
import { ZaloService } from '../channels/zalo.service';
import { DO_DAI_TOI_DA, LOI_CHAO_TOI_DA, SO_BAI_TOI_DA, SO_KHACH_TOI_DA } from '../common/broadcast';
import { Channel } from '../generated/prisma/client';
import { BroadcastsService } from './broadcasts.service';

class KhachQuery {
  @IsOptional() @IsEnum(Channel) channel?: Channel;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  /** Tải dần (2026-12-01): mỗi lần 30 khách, kéo xuống thì lấy tiếp từ `skip`. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(SO_KHACH_TOI_DA) take?: number;
  /** "1": chỉ khách gửi được (bỏ Facebook quá 24 giờ), dùng cho nút Chọn tất cả. */
  @IsOptional() @IsIn(['0', '1']) sendable?: string;
}

class BaiVietQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20) take?: number;
  @IsOptional() @IsIn(['normal', 'video']) type?: string;
}

/** Gửi dạng multipart (kèm ảnh) nên danh sách hội thoại đến dưới dạng chuỗi JSON. */
class TaoDto {
  @IsString() @MaxLength(DO_DAI_TOI_DA, { message: `Nội dung tối đa ${DO_DAI_TOI_DA} ký tự` }) text: string;
  @Transform(({ value }) => {
    if (Array.isArray(value)) return value;
    try {
      return JSON.parse(String(value));
    } catch {
      return value;
    }
  })
  @IsArray({ message: 'Chọn khách nhận' })
  @ArrayMinSize(1, { message: 'Chọn ít nhất 1 khách' })
  @ArrayMaxSize(SO_KHACH_TOI_DA, { message: `Mỗi lần gửi tối đa ${SO_KHACH_TOI_DA} khách` })
  @IsUUID('all', { each: true })
  conversationIds: string[];
  /** Dùng lại ảnh của mẫu đã lưu thay vì tải ảnh mới. */
  @IsOptional() @IsUUID() templateImageId?: string;
}

class BaiGuiDto {
  @IsString() @Matches(/^[\w-]{1,64}$/, { message: 'Mã bài viết không hợp lệ' }) id: string;
  @IsString() @MaxLength(300) title: string;
  @IsString() @MaxLength(500) link: string;
}

/** Gửi bài viết Zalo cho khách (2026-12-08). `names`: tên gọi sale sửa cho từng hội thoại, thay vào {tên khách}. */
class GuiBaiDto {
  @IsArray({ message: 'Chọn bài viết' })
  @ArrayMinSize(1, { message: 'Chọn ít nhất 1 bài viết' })
  @ArrayMaxSize(SO_BAI_TOI_DA, { message: `Mỗi lần gửi tối đa ${SO_BAI_TOI_DA} bài` })
  @ValidateNested({ each: true })
  @Type(() => BaiGuiDto)
  articles: BaiGuiDto[];
  @IsArray({ message: 'Chọn khách nhận' })
  @ArrayMinSize(1, { message: 'Chọn ít nhất 1 khách' })
  @ArrayMaxSize(SO_KHACH_TOI_DA, { message: `Mỗi lần gửi tối đa ${SO_KHACH_TOI_DA} khách` })
  @IsUUID('all', { each: true })
  conversationIds: string[];
  @IsOptional() @IsString() @MaxLength(LOI_CHAO_TOI_DA, { message: `Lời chào tối đa ${LOI_CHAO_TOI_DA} ký tự` }) greeting?: string;
  @IsIn(['card', 'link'], { message: 'Chọn cách gửi' }) mode: 'card' | 'link';
  @IsOptional() @IsObject() names?: Record<string, unknown>;
}

class MauDto {
  @IsString() @MaxLength(DO_DAI_TOI_DA, { message: `Nội dung tối đa ${DO_DAI_TOI_DA} ký tự` }) text: string;
  @IsOptional() @IsUUID() templateImageId?: string;
}

/** Gửi quảng cáo đồng loạt (2026-11-30): sale, admin, admin phòng (trong phạm vi phòng) đều dùng được; Digital không. */
@Controller('broadcasts')
export class BroadcastsController {
  constructor(private svc: BroadcastsService, private zalo: ZaloService) {}

  @Get('recipients')
  khach(@CurrentUser() me: AuthUser, @Query() q: KhachQuery) {
    return this.svc.khachNhan(me, q);
  }

  /** Bài viết đã đăng trên Zalo OA (chỉ xem, 2026-12-07). Lỗi Zalo trả về thông báo tiếng Việt cho giao diện. */
  @Get('articles')
  baiViet(@Query() q: BaiVietQuery) {
    return this.zalo.layBaiViet(q.skip ?? 0, q.take ?? 20, q.type === 'video' ? 'video' : 'normal');
  }

  @Post('articles/send')
  guiBai(@CurrentUser() me: AuthUser, @Body() dto: GuiBaiDto) {
    return this.svc.guiBai(me, dto);
  }

  @Get('articles/:id')
  chiTietBai(@Param('id') id: string) {
    if (!/^[\w-]{1,64}$/.test(id)) throw new BadRequestException('Mã bài viết không hợp lệ');
    return this.zalo.layChiTietBai(id);
  }

  @Get('templates')
  mau(@CurrentUser() me: AuthUser) {
    return this.svc.mauDanhSach(me);
  }

  @Post('templates')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  luuMau(@CurrentUser() me: AuthUser, @Body() dto: MauDto, @UploadedFile() file?: Express.Multer.File) {
    if (file && !file.mimetype.startsWith('image/')) throw new BadRequestException('Chỉ lưu kèm được ảnh');
    return this.svc.luuMau(me, dto, file);
  }

  @Delete('templates/:id')
  xoaMau(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.xoaMau(me, id);
  }

  @Get()
  danhSach() {
    return this.svc.danhSach();
  }

  @Get(':id')
  chiTiet(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.chiTiet(id);
  }

  @Post()
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  tao(@CurrentUser() me: AuthUser, @Body() dto: TaoDto, @UploadedFile() file?: Express.Multer.File) {
    if (file && !file.mimetype.startsWith('image/')) throw new BadRequestException('Chỉ gửi kèm được ảnh');
    return this.svc.tao(me, dto, file);
  }
}
