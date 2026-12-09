import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/auth.decorators';
import { TEN_ANH_BAI, duongDanAnhBai } from '../common/bai-viet-zalo';
import { StorageService } from './storage.service';

/**
 * Ảnh bài viết Zalo (2026-12-09). **Công khai** vì Zalo phải tự tải được ảnh qua link (Zalo không có API tải ảnh bài viết).
 * Chủ dự án đồng ý lưu ảnh trên VPS và ai có link cũng xem được. Tên file là uuid ngẫu nhiên do máy chủ đặt, chỉ nhận đúng
 * dạng `uuid.jpg`, file luôn là JPEG đã qua sharp nên không phát được nội dung khác.
 */
@Public()
@Controller('public/article-images')
export class AnhBaiVietController {
  constructor(private storage: StorageService) {}

  @Get(':ten')
  async xem(@Param('ten') ten: string, @Res() res: Response) {
    if (!TEN_ANH_BAI.test(ten)) throw new NotFoundException('Không tìm thấy ảnh');
    const path = duongDanAnhBai(ten);
    if (this.storage.laODia) {
      const tep = await this.storage.tepODia(path);
      if (!tep) throw new NotFoundException('Không tìm thấy ảnh');
      res.set({ 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable' });
      return res.sendFile(tep.rel, { root: tep.root });
    }
    const url = await this.storage.linkTam(path, 300);
    if (!url) throw new NotFoundException('Không tìm thấy ảnh');
    return res.redirect(302, url);
  }
}
