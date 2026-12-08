import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import type { Response } from 'express';
import { AuthUser, CurrentUser } from '../auth/auth.decorators';
import { GIOI_HAN_TEP_TOI_DA } from '../common/attachments';
import { BIEU_CAM } from '../common/reactions';
import { DO_DAI_TIN_TOI_DA, SO_NGUOI_NHOM_TOI_DA } from '../common/noi-bo';
import { StorageService } from '../storage/storage.service';
import { NoiBoService } from './noi-bo.service';

class ListQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}
class FindQuery {
  @IsString() @MaxLength(200) email: string;
}
class MessagesQuery {
  @IsOptional() @IsUUID() before?: string;
  @IsOptional() @IsUUID() around?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) take?: number;
}
class SearchQuery {
  @IsString() @MaxLength(100) q: string;
}
class DirectDto {
  @IsUUID() userId: string;
}
class GroupDto {
  @IsArray() @ArrayMinSize(2, { message: 'Nhóm cần ít nhất 3 người, bạn thêm ít nhất 1 người nữa nhé' }) @ArrayMaxSize(SO_NGUOI_NHOM_TOI_DA) @IsUUID('all', { each: true }) memberIds: string[];
  @IsOptional() @IsString() @MaxLength(200) name?: string;
}
class SendDto {
  @IsString() @MaxLength(DO_DAI_TIN_TOI_DA, { message: `Tin nhắn tối đa ${DO_DAI_TIN_TOI_DA} ký tự` }) text: string;
  @IsOptional() @IsUUID() replyToId?: string;
}
/** Gửi kèm file (multipart): chữ không bắt buộc. */
class SendFileDto {
  @IsOptional() @IsString() @MaxLength(DO_DAI_TIN_TOI_DA) text?: string;
  @IsOptional() @IsUUID() replyToId?: string;
}
class EditDto {
  @IsString() @MaxLength(DO_DAI_TIN_TOI_DA) text: string;
}
class ReactDto {
  @ValidateIf((_, v) => v !== null) @IsIn(BIEU_CAM) emoji: string | null;
}
class PinDto {
  @IsBoolean() pinned: boolean;
}
class MuteDto {
  @IsBoolean() muted: boolean;
}
class RenameDto {
  @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(200) name: string | null;
}
class MembersDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(SO_NGUOI_NHOM_TOI_DA) @IsUUID('all', { each: true }) userIds: string[];
}
class RoleDto {
  @IsIn(['DEPUTY', 'MEMBER']) role: 'DEPUTY' | 'MEMBER';
}
class TransferDto {
  @IsUUID() userId: string;
}

/** Chat nội bộ giữa nhân viên (tab Nội bộ của trang Hội thoại). Mọi vai trò nhắn tin dùng được, Digital không. */
@Controller('noi-bo')
export class NoiBoController {
  constructor(private svc: NoiBoService, private storage: StorageService) {}

  @Get('chats')
  list(@CurrentUser() me: AuthUser, @Query() q: ListQuery) {
    return this.svc.danhSach(me, q.q);
  }

  /** Tìm đồng nghiệp bằng đúng Gmail. Giới hạn số lần để không dò được danh sách Gmail. */
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('users/find')
  find(@CurrentUser() me: AuthUser, @Query() q: FindQuery) {
    return this.svc.timNguoi(me, q.email);
  }

  @Get('contacts')
  contacts(@CurrentUser() me: AuthUser) {
    return this.svc.danhBa(me);
  }

  @Post('direct')
  @HttpCode(200)
  direct(@CurrentUser() me: AuthUser, @Body() dto: DirectDto) {
    return this.svc.moChat1v1(me, dto.userId);
  }

  @Post('groups')
  group(@CurrentUser() me: AuthUser, @Body() dto: GroupDto) {
    return this.svc.taoNhom(me, dto);
  }

  @Get('chats/:id')
  detail(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.chiTiet(me, id);
  }

  @Get('chats/:id/messages')
  messages(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: MessagesQuery) {
    return this.svc.tin(me, id, q);
  }

  @Get('chats/:id/search')
  search(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: SearchQuery) {
    return this.svc.timTrongChat(me, id, q.q);
  }

  @Get('chats/:id/files')
  files(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.tepDaGui(me, id);
  }

  @Post('chats/:id/messages')
  send(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendDto) {
    return this.svc.gui(me, id, dto);
  }

  @Post('chats/:id/messages/file')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: GIOI_HAN_TEP_TOI_DA, files: 1 } }))
  sendFile(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendFileDto, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Chưa chọn file');
    return this.svc.gui(me, id, dto, file);
  }

  @Post('chats/:id/read')
  @HttpCode(200)
  read(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.daDoc(me, id);
  }

  @Patch('chats/:id/me')
  mute(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MuteDto) {
    return this.svc.tatThongBao(me, id, dto.muted);
  }

  @Patch('chats/:id')
  rename(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RenameDto) {
    return this.svc.doiTen(me, id, dto.name);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('chats/:id/avatar')
  @UseInterceptors(FileInterceptor('avatar', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  avatar(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Chưa chọn ảnh');
    return this.svc.doiAnh(me, id, file);
  }

  @Get('chats/:id/avatar')
  async xemAnh(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const path = await this.svc.duongDanAnhNhom(me, id);
    const loai = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[path.split('.').pop()?.toLowerCase() ?? ''];
    return this.phat(res, path, loai ?? 'application/octet-stream', 'anh-nhom');
  }

  @Post('chats/:id/members')
  addMembers(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MembersDto) {
    return this.svc.themThanhVien(me, id, dto.userIds);
  }

  @Delete('chats/:id/members/:userId')
  removeMember(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.svc.xoaThanhVien(me, id, userId);
  }

  @Patch('chats/:id/members/:userId')
  setRole(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string, @Body() dto: RoleDto) {
    return this.svc.doiVaiTro(me, id, userId, dto.role);
  }

  @Post('chats/:id/transfer')
  @HttpCode(200)
  transfer(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransferDto) {
    return this.svc.chuyenChuNhom(me, id, dto.userId);
  }

  @Post('chats/:id/leave')
  @HttpCode(200)
  leave(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.roiNhom(me, id);
  }

  @Delete('chats/:id')
  dissolve(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.giaiTan(me, id);
  }

  @Patch('messages/:id')
  edit(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EditDto) {
    return this.svc.suaTin(me, id, dto.text);
  }

  @Post('messages/:id/recall')
  @HttpCode(200)
  recall(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.thuHoi(me, id);
  }

  @Post('messages/:id/react')
  @HttpCode(200)
  react(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReactDto) {
    return this.svc.thaBieuCam(me, id, dto.emoji);
  }

  @Post('messages/:id/pin')
  @HttpCode(200)
  pin(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PinDto) {
    return this.svc.ghim(me, id, dto.pinned);
  }

  /** Xem file trong chat nội bộ: cần đăng nhập và là thành viên hội thoại (không dùng link ký công khai như file của khách). */
  @Get('files/:id')
  async file(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const f = await this.svc.duongDanTep(me, id);
    return this.phat(res, f.path, f.type, f.name);
  }

  private async phat(res: Response, path: string, type: string, name: string) {
    if (this.storage.laODia) {
      const tep = await this.storage.tepODia(path);
      if (!tep) throw new NotFoundException('Không tìm thấy file');
      res.set({
        'Content-Type': type,
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': "inline; filename*=UTF-8''" + encodeURIComponent(name),
        'Cache-Control': 'private, max-age=3600',
      });
      return res.sendFile(tep.rel, { root: tep.root });
    }
    const url = await this.storage.linkTam(path, 60);
    if (!url) throw new NotFoundException('Không mở được file, bạn thử lại sau ít phút nhé');
    return res.redirect(302, url);
  }
}
