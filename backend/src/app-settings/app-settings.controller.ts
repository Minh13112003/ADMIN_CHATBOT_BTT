import { Body, Controller, Get, Patch } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../auth/auth.decorators';
import { Role } from '../generated/prisma/client';
import { AppSettingsService } from './app-settings.service';

class CapNhatCaiDatDto {
  @IsBoolean() autoAssign: boolean;
}

/** Cài đặt chung của hệ thống: chỉ admin toàn quyền xem và đổi (backend kiểm tra, không chỉ ẩn nút). */
@Roles(Role.ADMIN)
@Controller('app-settings')
export class AppSettingsController {
  constructor(private svc: AppSettingsService) {}

  @Get()
  async xem() {
    return { autoAssign: await this.svc.tuDongChiaLai() };
  }

  @Patch()
  async doi(@CurrentUser() me: AuthUser, @Body() dto: CapNhatCaiDatDto) {
    return { autoAssign: await this.svc.datTuDongChiaLai(dto.autoAssign, me.id) };
  }
}
