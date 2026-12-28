# Quyền đăng bài `pages_manage_posts` (để sau)

Chủ dự án hoãn ngày 2026-12-28 để không đụng bài đang có trên Trang. Code đã viết nhưng đang tắt. Mở lại: đổi `DANG_BAI_BAT` thành `true` ở `backend/src/common/facebook.ts` và `frontend/src/pages/FacebookPage.tsx`, thêm quyền vào `QUYEN_THEM`, tạo lại Page token có thêm quyền này.

Thêm vào ô hướng dẫn kiểm thử:

```
6. Click "Soạn bài viết" (Write a post) to publish or schedule a post. Use "Sửa" (Edit) or "Xoá" (Delete) on a post created from this app. Please delete test posts afterwards because this is our live Page.
```

# Video 4. Đăng bài lên Trang

## Câu mô tả (dán vào quyền)

**pages_manage_posts**
```
We use pages_manage_posts to let our managers publish or schedule posts about our tours on our own Page from inside our app, and to edit or delete those posts, for example when a price or departure date changes. Every post is written and published manually by a manager; nothing is posted automatically.
```

## Kịch bản

Đăng nhập **admin phòng** hoặc admin. Bài đăng ngay là **bài thật, khách nhìn thấy**: soạn nội dung tử tế, quay xong thì xoá.

| # | Làm gì | Phải thấy | Phụ đề |
|---|---|---|---|
| 1 | **Tính năng & tiện ích** → **Trang Facebook** → **Soạn bài viết** | Khung soạn bài | `A manager writes a post for our own Page.` |
| 2 | Gõ nội dung giới thiệu tour, chọn 1 ảnh, bấm **Đăng ngay** | "Đã đăng bài lên Trang." | `The manager publishes the post.` |
| 3 | Mở Trang trên Facebook, tải lại | Bài vừa đăng | `The post appears on our Page.` |
| 4 | Về trang quản trị, bài đó bấm **Sửa**, đổi vài chữ, **Lưu** | Nội dung mới | `The manager edits the post.` |
| 5 | **Soạn bài viết**, chọn ngày giờ mai, **Hẹn đăng** | Bài nằm ở **Đang hẹn đăng** | `Posts can also be scheduled.` |
| 6 | Bài hẹn: **Xoá** → bấm lần nữa | Bài hẹn biến mất | `The manager cancels the scheduled post.` |
| 7 | Bài đã đăng: **Xoá** → bấm lần nữa, sang Facebook tải lại | Bài không còn | `The manager deletes the post.` |
