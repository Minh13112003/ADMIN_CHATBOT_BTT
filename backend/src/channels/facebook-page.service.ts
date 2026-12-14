import { BadRequestException, Injectable } from '@nestjs/common';
import { docBaiViet, docBinhLuan, laIdFacebook } from '../common/facebook';
import { FacebookService } from './facebook.service';

const TRUONG_BINH_LUAN = 'id,from,message,created_time,is_hidden,can_hide,can_remove,can_reply_privately,attachment';

/**
 * Bài viết và bình luận của Trang Facebook. Đọc thẳng từ Meta mỗi lần mở trang, không lưu vào database.
 * Cần thêm quyền `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`,
 * `pages_manage_engagement`; thiếu quyền thì Meta báo lỗi và câu lỗi hiện lên giao diện. Chưa chạy với Trang thật.
 */
@Injectable()
export class FacebookPageService {
  constructor(private fb: FacebookService) {}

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
