import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KHOA_TU_DONG_CHIA_LAI, tuDongChiaLaiBat } from '../common/cai-dat';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AppSettingsService {
  constructor(private prisma: PrismaService, private config: ConfigService) {}

  private async doc(khoa: string): Promise<string | null> {
    const dong = await this.prisma.appSetting.findUnique({ where: { key: khoa }, select: { value: true } });
    return dong?.value ?? null;
  }

  /** Tự chia và tự chuyển người xử lý đang bật hay tắt. Đọc mỗi lần, nên bấm nút là có tác dụng ngay. */
  async tuDongChiaLai(): Promise<boolean> {
    return tuDongChiaLaiBat(await this.doc(KHOA_TU_DONG_CHIA_LAI), this.config.get('TU_DONG_CHIA_LAI'));
  }

  async datTuDongChiaLai(bat: boolean, userId: string): Promise<boolean> {
    const value = bat ? '1' : '0';
    await this.prisma.appSetting.upsert({
      where: { key: KHOA_TU_DONG_CHIA_LAI },
      create: { key: KHOA_TU_DONG_CHIA_LAI, value, updatedById: userId },
      update: { value, updatedById: userId },
    });
    return bat;
  }
}
