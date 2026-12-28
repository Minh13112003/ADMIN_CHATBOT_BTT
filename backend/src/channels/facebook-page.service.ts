import { BadRequestException, Injectable } from '@nestjs/common';
import { CHI_SO_BAI, CHI_SO_THEO_DOI, CHI_SO_TRANG, docBaiViet, docBinhLuan, docChiSo, ganChiSo, gioHenDang, laIdFacebook, type KySoLieu } from '../common/facebook';
import { AttachmentsService, nenJpeg } from '../storage/attachments.service';
import { FacebookService, GioiHanFbError } from './facebook.service';

const TRUONG_BINH_LUAN = 'id,from,message,created_time,is_hidden,can_hide,can_remove,can_reply_privately,attachment';

/**
 * Bài viết và bình luận của Trang Facebook. Đọc thẳng từ Meta mỗi lần mở trang, không lưu vào database.
 * Cần thêm quyền `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`,
 * `pages_manage_engagement`, `pages_manage_posts` (đăng, sửa, xoá bài), `read_insights` (số liệu); thiếu quyền thì Meta báo lỗi và câu lỗi hiện lên giao diện. Chưa chạy với Trang thật.
 */
@Injectable()
export class FacebookPageService {
  constructor(private fb: FacebookService, private tep: AttachmentsService) {}

  private async pageId() {
    const id = (await this.fb.doc()).pageId;
    if (!id) throw new BadRequestException('Facebook chưa được kết nối. Admin vào trang Kênh kết nối trước.');
    return id;
  }

  private id(v: string) {
    if (!laIdFacebook(v)) throw new BadRequestException('Mã bài viết hoặc bình luận không hợp lệ');
    return v;
  }

  private tiep(j: Record<string, any>): string | null {
    return j.paging?.next && typeof j.paging?.cursors?.after === 'string' ? j.paging.cursors.after : null;
  }

  async baiViet(after?: string) {
    const j = await this.fb.goi(`/${await this.pageId()}/published_posts`, {
      query: { fields: 'id,message,created_time,permalink_url,full_picture,comments.limit(0).summary(total_count)', limit: '10', ...(after ? { after } : {}) },
    });
    return { items: docBaiViet(j.data), tiep: this.tiep(j) };
  }

  /**
   * Đọc nhiều chỉ số một lần. Một chỉ số bị Meta bỏ có thể làm hỏng cả lời gọi, nên lỗi thì hỏi lại từng chỉ số và giữ cái đọc được;
   * hỏng hết (thiếu quyền, token hỏng) thì báo lỗi. Hết hạn mức gọi API thì dừng ngay.
   */
  private async chiSo(id: string, ten: string[], period: string): Promise<Record<string, number>> {
    const hoi = async (metric: string) => docChiSo((await this.fb.goi(`/${id}/insights`, { query: { metric, period } })).data);
    try {
      return await hoi(ten.join(','));
    } catch (e) {
      // Chỉ lỗi tên chỉ số mới đáng hỏi lại; lỗi quyền hay token thì hỏi lại chỉ tốn hạn mức.
      if (e instanceof GioiHanFbError || ten.length < 2 || !/metric/i.test((e as Error).message)) throw e;
      const ra: Record<string, number> = {};
      let duoc = 0;
      for (const t of ten) {
        try {
          Object.assign(ra, await hoi(t));
          duoc++;
        } catch (loi) {
          if (loi instanceof GioiHanFbError) throw loi;
        }
      }
      if (!duoc) throw e;
      return ra;
    }
  }

  /** Số liệu cả Trang trong 7 hoặc 28 ngày gần nhất. Meta chỉ có số liệu cho Trang từ 100 lượt thích. */
  async soLieuTrang(ky: KySoLieu) {
    const id = await this.pageId();
    const so = await this.chiSo(id, Object.values(CHI_SO_TRANG), ky);
    const theoDoi = await this.chiSo(id, [CHI_SO_THEO_DOI], 'day').catch((e) => {
      if (e instanceof GioiHanFbError) throw e;
      return {} as Record<string, number>;
    });
    return { ...ganChiSo(CHI_SO_TRANG, so), theoDoi: theoDoi[CHI_SO_THEO_DOI] ?? null };
  }

  /** Số liệu một bài, tính từ lúc đăng. */
  async soLieuBai(postId: string) {
    return ganChiSo(CHI_SO_BAI, await this.chiSo(this.id(postId), Object.values(CHI_SO_BAI), 'lifetime'));
  }

  async baiHenDang() {
    const j = await this.fb.goi(`/${await this.pageId()}/scheduled_posts`, { query: { fields: 'id,message,scheduled_publish_time,full_picture', limit: '25' } });
    return { items: docBaiViet(j.data) };
  }

  /** Đăng ngay hoặc hẹn giờ. Có ảnh thì đăng qua `/photos`, không thì `/feed` (chữ, có thể kèm link). */
  async dang(dto: { message?: string; link?: string; scheduledAt?: string }, anh?: { buffer: Buffer; originalname?: string }) {
    const chu = (dto.message ?? '').trim();
    const link = (dto.link ?? '').trim();
    if (!chu && !link && !anh) throw new BadRequestException('Bài viết đang trống');
    if (link && anh) throw new BadRequestException('Mỗi bài chỉ kèm một ảnh hoặc một link, không kèm cả hai');
    let hen: number | null = null;
    if (dto.scheduledAt) {
      const g = gioHenDang(dto.scheduledAt);
      if (typeof g === 'string') throw new BadRequestException(g);
      hen = g;
    }
    const pageId = await this.pageId();
    if (anh) {
      const t = await this.tep.chuanBi(anh);
      if (!t.anh) throw new BadRequestException('Chỉ đính kèm được ảnh');
      // Facebook không ghi nhận WebP trong các loại ảnh hỗ trợ: đổi sang JPEG.
      const webp = t.ext === 'webp';
      const data = webp ? await nenJpeg(t.data, 4 * 1024 * 1024) : t.data;
      if (!data) throw new BadRequestException('Ảnh quá lớn, bạn dùng ảnh nhỏ hơn nhé');
      const form = new FormData();
      if (chu) form.append('caption', chu);
      if (hen) {
        form.append('published', 'false');
        form.append('scheduled_publish_time', String(hen));
        form.append('unpublished_content_type', 'SCHEDULED');
      }
      form.append('source', new Blob([new Uint8Array(data)], { type: webp ? 'image/jpeg' : t.type }), webp ? 'anh.jpg' : t.name);
      await this.fb.goi(`/${pageId}/photos`, { method: 'POST', form });
    } else {
      await this.fb.goi(`/${pageId}/feed`, {
        method: 'POST',
        json: { ...(chu ? { message: chu } : {}), ...(link ? { link } : {}), ...(hen ? { published: false, scheduled_publish_time: hen } : {}) },
      });
    }
    return { ok: true };
  }

  /** Meta chỉ cho sửa bài do chính ứng dụng này đăng (tài liệu Pages API, mục Update a Post). */
  async suaBai(id: string, message: string) {
    await this.fb.goi(`/${this.id(id)}`, { method: 'POST', json: { message } });
    return { ok: true };
  }

  async xoa(id: string) {
    await this.fb.goi(`/${this.id(id)}`, { method: 'DELETE' });
    return { ok: true };
  }

  async binhLuan(postId: string, after?: string) {
    const pageId = await this.pageId();
    const j = await this.fb.goi(`/${this.id(postId)}/comments`, {
      query: {
        fields: `${TRUONG_BINH_LUAN},comments.limit(25){${TRUONG_BINH_LUAN}}`,
        filter: 'toplevel', order: 'reverse_chronological', limit: '25', ...(after ? { after } : {}),
      },
    });
    return { items: docBinhLuan(j.data, pageId), tiep: this.tiep(j) };
  }

  async traLoi(commentId: string, message: string) {
    await this.fb.goi(`/${this.id(commentId)}/comments`, { method: 'POST', json: { message } });
    return { ok: true };
  }

  /** Nhắn riêng vào Messenger cho người bình luận: mỗi bình luận một tin, trong 7 ngày (theo tài liệu Private Replies). */
  async nhanRieng(commentId: string, message: string) {
    await this.fb.goi('/me/messages', { method: 'POST', json: { recipient: { comment_id: this.id(commentId) }, message: { text: message } } });
    return { ok: true };
  }

  async an(commentId: string, hidden: boolean) {
    await this.fb.goi(`/${this.id(commentId)}`, { method: 'POST', json: { is_hidden: hidden } });
    return { ok: true };
  }
}
