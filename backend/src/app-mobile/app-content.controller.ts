import { BadRequestException, Body, Controller, Get, Header, NotFoundException, Param, Patch } from '@nestjs/common';
import { CurrentUser, Public, Roles, type AuthUser } from '../auth/auth.decorators';
import { docNoiDungMobile, LoiNoiDung, type NoiDungMobile } from '../common/mobile-content';
import { Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const KEY = 'mobile-content';
const NHAP = KEY + '-draft';

/**
 * Nội dung tab Tài khoản của app (Về BenThanh Tourist, Điều khoản & chính sách, Câu hỏi thường gặp).
 * Chưa xuất bản lần nào thì trả null: app và trang quản trị dùng nội dung có sẵn trong mã nguồn.
 */
@Controller()
export class AppContentController {
  constructor(private prisma: PrismaService) {}

  @Roles(Role.ADMIN)
  @Get('mobile-content')
  async admin() {
    const rows = await this.prisma.appSetting.findMany({ where: { key: { in: [KEY, NHAP] } } });
    const pub = rows.find((r) => r.key === KEY);
    const nhap = rows.find((r) => r.key === NHAP) ?? pub;
    const doc = (r?: { value: string }) => (r ? (JSON.parse(r.value) as NoiDungMobile) : null);
    return { draft: doc(nhap), published: doc(pub), changed: !!nhap && nhap.value !== pub?.value };
  }

  @Roles(Role.ADMIN)
  @Patch('mobile-content/:action')
  async save(@Param('action') action: string, @Body() body: Record<string, unknown>, @CurrentUser() me: AuthUser) {
    if (action !== 'draft' && action !== 'publish') throw new NotFoundException();
    const homNay = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    let value: string;
    try {
      value = JSON.stringify(docNoiDungMobile(body, action === 'publish', homNay));
    } catch (e) {
      if (e instanceof LoiNoiDung) throw new BadRequestException(e.message);
      throw e;
    }
    const keys = action === 'publish' ? [KEY, NHAP] : [NHAP];
    await this.prisma.$transaction(
      keys.map((key) => this.prisma.appSetting.upsert({ where: { key }, create: { key, value, updatedById: me.id }, update: { value, updatedById: me.id } })),
    );
    return { ok: true };
  }

  /** App đọc, không cần đăng nhập: chỉ bản đã xuất bản. */
  @Public()
  @Get('app/content')
  @Header('Cache-Control', 'public, max-age=60')
  async mobile() {
    const row = await this.prisma.appSetting.findUnique({ where: { key: KEY } });
    return { content: row ? (JSON.parse(row.value) as NoiDungMobile) : null };
  }
}
