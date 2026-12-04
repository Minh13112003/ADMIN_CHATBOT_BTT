# Trạng thái tính năng

Đọc file này đầu mỗi phiên, cập nhật cuối mỗi việc. Chỉ đổi sang **Đã chạy thật** khi chủ dự án xác nhận đã thử trên VPS.

- **Đã chạy thật**: chủ dự án đã thử trên https://chatadmin.benthanhtourist.com và thấy đúng.
- **Chỉ test giả**: có test đơn vị / dữ liệu giả, chưa thử với hệ thống thật (Zalo, Facebook...).
- **Chưa làm**.

## Kho sticker (2026-11-19)

- Admin tải WebP tại `/stickers`, xem ảnh động và ẩn khỏi kho. Sale chỉ xem/chọn, quyền được kiểm tra ở backend.
- Bảng chọn nổi phía trên nút sticker trong khung chat: lưới 4 cột, tìm kiếm, gần đây theo tài khoản trên trình duyệt. Chọn chỉ xem trước; bấm Gửi mới tạo tin. Không tự gửi khi mở kho hoặc tải sticker lên.
- Giữ WebP để xem trong kho, chuyển GIF đủ khung hình để gửi. Zalo dùng upload/gif + media_type gif (kèm width/height); Messenger dùng attachment image với file GIF. Chưa kiểm thử gửi thật trên hai kênh.
- Migration mới: `20261119090627_sticker_library` (chỉ thêm bảng và chỉ mục). Đã chạy trên PostgreSQL thử; chưa chạy migration trên database thật từ phiên làm việc này.
- Kiểm tra trước đó: typecheck, 355 test backend + 2 test frontend, build, smoke riêng sticker đều qua. Smoke cũ dừng ở fixture tạo sale không có departmentId (không liên quan sticker).
- Website thật ngày 2026-11-19: đăng nhập được nhưng `GET /api/v1/stickers` trả 404; chưa thể nhập bộ sticker. Không gọi API gửi tin cho khách thật.
- Bộ người dùng cung cấp: 50 GIF tại `D:\Ami-Fat-Cat-Stickers`; tạo 50 WebP tại thư mục con `webp`, đối chiếu số khung hình từng file, giữ nguyên GIF gốc.
- Trạng thái: **Chỉ test giả**; giao diện cần triển khai bản mới. Bộ chọn dùng màu theo giao diện sáng/tối hiện có.
- 2026-11-20: kiểm tra lại website, đăng nhập được nhưng API sticker vẫn 404. Đã kiểm tra đủ 50 WebP trong thư mục `webp` giữ số khung hình như GIF gốc và đúng giới hạn. Đóng gói mã nguồn riêng tại `out/sticker-update-20261120.zip`; chưa nhập ảnh lên website và không gửi tin cho khách.

## Zalo OA

| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Lưu thông tin kết nối (mã hoá), nút Thay đổi | Đã chạy thật | |
| Webhook nhận tin chữ của khách | Đã chạy thật | Chữ ký kiểm bằng OA Secret Key hoặc khoá ứng dụng |
| Kết nối OAuth, tự làm mới token | Đã chạy thật | Làm mới mỗi 5 phút khi còn dưới 20 phút |
| Nhân viên trả lời từ trang này sang Zalo | Đã chạy thật | Chưa gửi được ảnh/PDF sang Zalo |
| Tên và ảnh đại diện khách | Đã chạy thật | Cần migration `customer_avatar` |
| Nhập SĐT, bắt buộc SĐT khi chốt tour | Chỉ test giả | |
| Nhập khách cũ từ Zalo | Đã chạy thật | Lần đầu lỗi do thiếu migration |
| Tin OA gửi trên ứng dụng Zalo (`oa_send_*`) | Không nhận được | 2026-11-13: OA gửi ảnh, sticker từ trang Zalo OA, máy chủ không nhận sự kiện nào (log "Tin OA gửi" trống). Tin khách gửi vẫn tới. Đang chờ chủ dự án kiểm tra danh sách sự kiện webhook trên developers.zalo.me |
| Sticker/ảnh động khách gửi | Chỉ test giả | Sticker tới ngay qua webhook (2026-11-13) nhưng đứng yên: nay giữ khung hình WebP động, nhận GIF từ Zalo |
| Ảnh/PDF/sticker khách gửi qua webhook | Chỉ test giả | Tên trường `message.attachments[].payload.url` chưa kiểm chứng |
| Ảnh/sticker khi kéo tin cũ | Đã kiểm chứng định dạng | Log thật 2026-11-13: `photo` có `thumb,url,description`; `sticker` có `url`; `link` có `links`. `nosupport` và tin không có `type` KHÔNG kèm nội dung (tệp PDF, tin thoại...): không lấy được, chỉ ghi dòng báo |
| Trích dẫn (reply) tin cũ | Không làm được | API lịch sử Zalo không trả thông tin trích dẫn |
| Trích dẫn (reply) qua webhook, tin OA | Chỉ test giả | Tên trường (`quote_msg_id`, `quote`...) chưa kiểm chứng; log "trường lạ trong message" |
| Khách thả cảm xúc → log nội bộ | Chỉ test giả | Tên sự kiện chưa kiểm chứng; log "Bỏ qua sự kiện Zalo" |
| Chatbot AI tự trả lời Zalo | Chưa làm | Đã có hướng (webhook gọi chatbot), chờ chủ dự án quyết |
| Xin SĐT qua Zalo bằng thẻ `request_user_info` | Đã bỏ nút | 2026-11-13: thẻ bắt quét QR trên Zalo PC, form nhiều ô. Chủ dự án chọn dùng mẫu trả lời nhanh "Xin số điện thoại" (phím tắt `sdt`, migration `20261113150000_mau_xin_sdt`). API và sự kiện `user_submit_info` còn trong backend, không có nút gọi |
| Gửi ảnh (JPG/PNG ≤1 MB) / PDF (≤5 MB) sang Zalo | Chỉ test giả | `/v2.0/oa/upload/image|file`, chưa kiểm chứng |
| Thanh khung 48 giờ Zalo trong khung chat | Chỉ test giả | Tính từ `lastCustomerMessageAt` |
| Kênh kết nối: trạng thái token, hạn refresh token, tin gửi lỗi, cảnh báo | Chỉ test giả | Lỗi token và số tin lỗi giữ trong bộ nhớ, khởi động lại thì mất |
| Gợi ý trả lời bằng AI | Chưa làm | Cần gọi Gemini, chờ làm đợt sau |

## Facebook Messenger (viết 2026-11-18)

| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Lưu xong tự kiểm tra kết nối (token đúng Trang, khớp App Secret, tự đăng ký webhook, đăng ký Trang) | Chỉ test giả | `POST /channel-settings/facebook/test`; thành công thì thẻ Facebook hiện "Đã kết nối" |
| Webhook nhận tin khách (chữ, ảnh, sticker, PDF, bấm nút, trích dẫn) | Chỉ test giả | `X-Hub-Signature-256` kiểm bằng App Secret, mã chống trùng `fb:<mid>` |
| Tên, ảnh khách từ hồ sơ Messenger | Chỉ test giả | User Profile API |
| Nhân viên trả lời từ trang này sang Messenger (chữ, ảnh, PDF) | Chỉ test giả | Gửi trước khi lưu; quá 24 giờ thì Meta từ chối, báo lỗi cho sale |
| Tin nhân viên trả lời trên Meta Business Suite | Chỉ test giả | Sự kiện `message_echoes`, bỏ tin chính hệ thống gửi (cùng App ID) |
| Dòng nhắc khung 24 giờ trong khung chat | Chỉ test giả | |

## Digital (Nhu cầu tour)

| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Tự nhận địa điểm khách hỏi ("tour TQ" → Trung Quốc), 1 lượt/khách/địa điểm/ngày | Chỉ test giả | Cần migration `place_interests`. Danh sách địa danh bổ sung từ `rules.py` chatbot (NZ, Maldives, Bắc Âu...) |
| Quét tin nhắn cũ (nút admin) và khi Đồng bộ tin cũ Zalo | Chỉ test giả | Theo ngày của từng tin |
| Theo địa điểm: lượt hỏi, % trên tổng, Xem thống kê ra từng tin nhắn | Chỉ test giả | Bỏ tour con (chủ dự án yêu cầu 2026-11-13) |
| Tour chi tiết xếp theo doanh thu / số đơn chốt | Chỉ test giả | |

## App Mobile (chuyển API từ backend e-commerce, xem docs/app-mobile-api.md)

| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Đợt 1: đăng nhập SĐT, làm mới phiên, hồ sơ, đổi mật khẩu, PIN, lưu FCM token | Chỉ test giả | Cần migration `20261116090000_app_accounts`. App chưa sửa đường dẫn nên chưa thử được từ app |
| Sale tạo tài khoản / cấp lại mật khẩu ở menu ⋯ | Chỉ test giả | Cần khách có SĐT và đơn đã chốt |
| Lệnh `create-app-account` | Chỉ test giả | |
| Đợt 2: đặt tour từ app (đơn chờ xác nhận lên đầu hộp thư), lịch sử, số chỗ còn, ngày khởi hành, voucher chung | Chỉ test giả | Cần migration `20261116100000_app_bookings` |
| Trạng thái đơn app: Đã cọc / Đã thanh toán / Đã hoàn tiền (sale bấm ở cột Đơn tour), tự Đang đi tour / Hoàn thành, cộng điểm | Chỉ test giả | API thanh toán ghi ở roadmap "Việc còn nợ" |
| Voucher theo hạng thành viên + tối đa lượt/khách/tháng (trang Voucher, app chỉ hiện mã đúng hạng) | Chỉ test giả | Cần migration `20261116110000_app_phase3` |
| Chốt tour nhập người lớn / trẻ em (80%) / em bé (40%) | Chỉ test giả | Mọi đơn, không chỉ đơn app |
| Đợt 3: thông báo trong app, tour yêu thích, góp ý, ảnh đại diện (bỏ thân nhân) | Chỉ test giả | Cần migration `20261116110000_app_phase3` |
| Đợt 4: app trỏ backend mới, tour/tin/mẹo từ website, hạng theo điểm; chatbot đặt tour và đọc hồ sơ ở backend mới | Chỉ test giả | Chưa chạy app thật. Cần đặt `EXPO_PUBLIC_API_URL` (app) và `NESTJS_BASE_URL` (chatbot) là `https://chatadmin.benthanhtourist.com`. Zalo Mini App chưa sửa |

## Giao diện

| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Chưa đọc đậm + chấm xanh, Liên hệ có chuông | Chỉ test giả | 2026-11-13 |
| Xoá hội thoại (admin) | Chỉ test giả | |
| Hộp thư theo bản Stitch: bộ lọc trạng thái vào nút Bộ lọc, cột danh sách 380px | Chỉ test giả | |
| Giao diện tối mới (than ấm, bỏ tông xanh tím) | Chỉ test giả | |
| Trang cá nhân `/profile`: đổi ảnh đại diện, họ tên, mật khẩu; xem mã NV, chức vụ, đơn vị | Chỉ test giả | Cần migration `20261117090000_user_avatar`. Cài đặt bỏ mục Phiên đăng nhập & Bảo mật |
| Kênh kết nối: "Khách nhắn hôm nay" (số hội thoại có tin khách từ 00:00 giờ VN) | Chỉ test giả | Trước tên là "Hội thoại có tin khách hôm nay" |
| Tin nhắn kiểu Zalo: ẩn giờ/icon, rê chuột (cả hàng ngang) hiện ghim + trả lời, bấm tin xem nền tảng và ngày giờ, mốc ngày giữa các ngày, ảnh/sticker gửi riêng không viền | Chỉ test giả | 2026-11-17, chưa mở trình duyệt kiểm tra |
| Thống kê mới theo Stitch: 5 mảng (Khách & Quan tâm, Tour, Hiệu suất sale, Doanh thu đã chốt, Kênh & Chi phí AI) + Nhu cầu tour; kỳ 7 ngày / 30 ngày (theo ngày), quý (13 tuần, theo tuần); biểu đồ đường, miền, cột, cột chồng, tròn, phễu, bản đồ nhiệt, bong bóng, phân tán, thác nước, tần suất | Chỉ test giả | 2026-11-17. API `GET /stats/board`. Đã chạy thử truy vấn (chỉ đọc), chưa mở trình duyệt. Bản đồ nhiệt dùng giờ khách đòi gặp nhân viên (không quét bảng messages) |

| Thả biểu cảm vào tin (6 loại), menu "⋯" sửa / sao chép / xoá tin; bỏ dòng "Click vào để xem ngày chi tiết" và các dòng giải thích ở Nhu cầu tour, Thống kê | Chỉ test giả | 2026-11-26. Đã mở trình duyệt với dữ liệu giả ở 1440px và 390px. Zalo: gửi biểu cảm theo API diễn đàn, chưa chạy thật; Zalo không có API thu hồi tin |
| Xoá mềm hội thoại / tin (`isAvailable`), tab Khôi phục (admin toàn quyền: khôi phục, xoá hẳn) | Chỉ test giả | 2026-11-26. **Có migration** `20261126090000_soft_delete_reactions_activity` |
| Nhật ký thao tác `/activity` (admin toàn quyền, xem theo ngày) | Chỉ test giả | 2026-11-26. Ghi tự động mọi thao tác ghi thành công của nhân viên |
| Web chat: tin nhân viên sửa / thu hồi, biểu cảm hiện phía khách | Chỉ test giả | 2026-11-26, repo chatbot. App Mobile chưa hiện |
| Gửi quảng cáo đồng loạt `/broadcast`: 3 tab Soạn / Mẫu đã lưu / Lịch sử. Soạn toàn màn hình (nội dung + xem trước Zalo/Facebook/Web), chọn khách bên dưới (mặc định không ai; ô tick: ảnh, tên, nền tảng); không chọn khách thì Lưu mẫu, gửi thì tự lưu mẫu. Chữ + 1 ảnh, tối đa 500 khách, 1.000 ký tự | Chỉ test giả | 2026-11-30. **Có migration** `20261130090000_broadcasts` và `20261130150000_broadcast_templates`. Mẫu dùng chung cả công ty; người tạo, admin, admin phòng xoá được. Ô tiêu đề riêng (≤ 100 ký tự, gửi đi vẫn là dòng đầu), khung xem trước hiện ví dụ khi chưa soạn + nút "Dùng nội dung ví dụ". **Khách quan tâm** = khách nhắn lại trong 3 ngày sau khi nhận (SQL `$queryRaw` trong `danhSach`/`chiTiet`, chưa chạy trên database thật). Zalo gửi "tin truyền thông" (`/v3.0/oa/message/promotion`, định dạng lấy từ SDK bên thứ ba, chưa chạy thật); Facebook chỉ trong 24 giờ từ tin cuối của khách; Web/App thành tin nhân viên. Mọi vai trò nhắn tin đều gửi được |
| Bộ nút chung (theo yêu cầu "trẻ trung, có khung viền"): mọi nút có viền 1px, góc 10px, chữ đậm 500; `.btn-primary/secondary/soft/danger/ghost`, nút lọc `.chip`, nhóm chuyển đổi `.seg` (globals.css). Rê chuột viền đỏ + nền hồng nhạt. Dòng danh sách, mục menu, nút hiện khi rê trên tin nhắn giữ nguyên | Chỉ test giả | 2026-11-30. Mở trình duyệt dữ liệu giả 1440px / 390px, sáng và tối |

## Lưu ý trước khi bàn giao

Những chỗ đang nới ra để thử, phải siết lại trước khi bàn giao cho công ty dùng thật:

- **Xoá voucher** (mở 2026-11-17 để thử): hiện admin toàn quyền xoá được mọi voucher, admin phòng xoá được voucher của phòng mình. **Quy tắc thật khi bàn giao:**
  - Chỉ **người tạo** voucher mới được xoá voucher đó.
  - Admin toàn quyền chỉ thấy voucher giảm bao nhiêu (%, số tiền) cho tour nào, **không thấy mã voucher**.
  - Mã voucher chỉ admin phòng ban đã tạo voucher đó mới thấy.
  - Chỗ cần sửa: `backend/src/vouchers/vouchers.controller.ts` (`remove`, `list`/`ra` ẩn `code` theo người xem) và `frontend/src/pages/VouchersPage.tsx`.
- **Tự lấy tin Zalo 30 ngày mỗi lần khởi động** (`ZALO_SYNC_ON_START`): nhiều khách thì tốn nhiều lần gọi API Zalo; khi đã ổn định có thể tắt (`ZALO_SYNC_ON_START=0`) và chỉ bấm tay khi cần.
- **Facebook: thay Page access token bằng token của Người dùng hệ thống (System User)** (ghi 2026-11-18). Token hiện tại tạo từ tài khoản Facebook cá nhân của chủ dự án nên gắn với quyền của người đó: bị gỡ quyền Trang, đổi mật khẩu hoặc nghỉ việc thì tin Messenger ngừng về. Cách bền: admin hồ sơ doanh nghiệp BenThanh Tourist vào business.facebook.com → Cài đặt doanh nghiệp → Người dùng hệ thống, tạo người dùng, gán Trang (toàn quyền) và ứng dụng (ứng dụng phải thuộc hồ sơ doanh nghiệp), tạo mã với quyền `pages_messaging`, `pages_manage_metadata` (không hết hạn), dán vào ô Page access token ở trang Kênh kết nối. Không hạ quyền của người đã tạo token hiện tại cho tới khi thay xong.
- **Facebook: ứng dụng Meta đã chạy thật ở chế độ thử (2026-11-18); còn phải gửi Xét duyệt ứng dụng và chuyển Live** để mọi khách nhắn được (xem `docs/roadmap.md`).

## Nhật ký

Mỗi dòng: ngày, việc, lệnh cập nhật VPS (ghi rõ có migration không).

- 2026-11-12: ảnh đại diện khách (**có migration** `20261112140000_customer_avatar`), nhập SĐT, nhập khách cũ. Bài học: luôn chạy `prisma migrate deploy` sau khi build.
- 2026-11-13 (4facaad): tin OA gửi, ảnh/PDF qua webhook, trích dẫn, cảm xúc; danh sách chưa đọc đậm hơn. Không có migration.
- 2026-11-13: kéo tin cũ tải ảnh/PDF, trích dẫn cho tin cũ và tin OA; thêm file này. Không có migration.

- 2026-11-13: Digital tự nhận địa điểm, xếp tour theo doanh thu/đơn chốt. **Có migration** `20261113090000_place_interests`.
- 2026-11-13: hộp thư theo Stitch, gửi ảnh/PDF và xin SĐT qua Zalo, trạng thái Zalo ở Kênh kết nối, giao diện tối mới. Không có migration mới (ngoài `place_interests` ở trên).
- 2026-11-13: tin cũ Zalo hiện "[OA gửi tin nhắn qua Zalo...]" (loại text, không chữ): nay tìm link ở mọi trường, tải tệp không lọc theo loại, log "Lịch sử Zalo tin không chữ". Không có migration. VPS build lỗi EOF do hết RAM (3,3 GB) và 47 GB bộ nhớ đệm build: dọn `docker builder prune -f`, build từng cái.
- 2026-11-13: bảng Theo địa điểm bỏ tour con, thêm % và hộp tin nhắn; quét tin cũ; thêm địa danh từ chatbot; khách chia sẻ số thì đẩy hội thoại lên đầu. Bỏ nút Xin số điện thoại, thay bằng mẫu trả lời nhanh. **Có migration** `20261113150000_mau_xin_sdt` (chỉ thêm 1 mẫu).
- 2026-11-16: Voucher theo hạng + lượt/tháng, chốt tour nhập người lớn/trẻ em/em bé, App Mobile đợt 3 (thông báo, yêu thích, góp ý, ảnh đại diện; bỏ thân nhân), sửa app và chatbot sang backend mới. **Có migration** `20261116110000_app_phase3`.
- 2026-11-16: App Mobile đợt 2 (đặt tour, trạng thái đơn, điểm thưởng 6 bậc, voucher chung, ngày khởi hành). **Có migration** `20261116100000_app_bookings`.
- 2026-11-16: App Mobile đợt 1 (tài khoản app, đăng nhập SĐT, hồ sơ, PIN; sale tạo tài khoản trong menu ⋯; lệnh create-app-account). **Có migration** `20261116090000_app_accounts`. Sticker WebP động, nhận GIF từ Zalo (không migration).
- 2026-11-13: danh sách hội thoại ghi người gửi tin cuối ("Bạn:", "Khách:", tên đồng nghiệp, "Zalo OA:"), đọc 1 dòng/hội thoại qua chỉ mục. Không có migration.
- 2026-11-13: hộp thống kê địa điểm thêm biểu đồ 7 ngày, tin nhắn dạng bảng 10 dòng/trang có nút số trang, bộ lọc kênh chỉ hiện kênh có tin. Chỉ frontend, không có migration.
- 2026-11-17: trang cá nhân (ảnh, họ tên, mật khẩu), form tạo tài khoản rộng hơn, bỏ Phiên đăng nhập trong Cài đặt, đổi tên "Khách nhắn hôm nay". **Có migration** `20261117090000_user_avatar`.
- 2026-11-17: tin nhắn kiểu Zalo (rê chuột, bấm xem chi tiết, mốc ngày). Chỉ frontend, không có migration.
- 2026-11-17: trang Thống kê làm lại theo thiết kế Stitch, API mới `GET /stats/board?range=7d|30d|quarter` (một lần gọi đủ 5 mảng, lưu tạm 5 phút); `/stats/orders` nhận thêm `range`. Không có migration.
- 2026-11-17: lấy tin cũ Zalo theo **30 ngày gần đây** (trước: tối đa 300 khách, 50 tin mỗi khách nên thiếu tin cũ): nút ở hộp kết nối Zalo đổi thành "Lấy tin 30 ngày từ Zalo", "Đồng bộ tin cũ" từng hội thoại cũng lấy 30 ngày (tối đa 1.000 tin/khách), xong tự nhận diện địa điểm quan tâm. Không có migration.
- 2026-11-17: form tạo tài khoản có thêm vai trò **Admin toàn quyền** (chỉ admin toàn quyền tạo, không gắn phòng ban). Không có migration.
- 2026-11-19: sửa chatbot theo báo cáo thử Zalo: chatbot đọc tin nhân viên (API mới `GET /ingest/staff-history`, chỉ đọc), báo nhân viên sớm khi khách để lại SĐT (chỉ khi hồ sơ chưa có số) / đoàn công ty / chỉ cần vé máy bay hoặc khách sạn lẻ, giá theo độ tuổi (2-11 tuổi 80%, dưới 2 tuổi 40%), quy tắc nêu số chỗ, sửa 2 câu viết sẵn hiểu sai. Thử lại 58 lượt: Đúng 12 → 24, Sai 16 → 9. Chatbot chưa nối vào Zalo/Facebook nên tác dụng ngay ở web và app. Sửa ở `D:\ChatBot` (repo riêng, chưa commit). Không có migration.
- 2026-11-19: Facebook thử thật với tài khoản tester: tin về Hộp thư, trả lời sang Messenger đều chạy, nhưng khách hiện "Khách chưa rõ tên", không có ảnh. Đọc hồ sơ khách giờ thử lần lượt nhiều bộ trường (`name,first_name,last_name,profile_pic` → bỏ bớt) để thiếu tên vẫn lấy được ảnh, và lý do thất bại gần nhất hiện ở thẻ Facebook trang Kênh kết nối. Token đã có `pages_read_engagement` (thẻ hiện đúng tên Trang) nhưng log VPS vẫn báo "Unsupported get request" khi đọc hồ sơ khách (Meta không cho đọc `/{psid}` với tester), nên thêm đường thứ hai lấy tên từ `/me/conversations?user_id=`; ảnh đại diện có thể vẫn trống tới khi ứng dụng Live. Chưa xác nhận trên VPS. Không có migration.
- 2026-11-19: thử chatbot lần 3 với 9 khách Zalo mới (41 lượt, chưa sửa gì thêm): Đúng 13, An toàn 10, Tạm ổn 11, Sai 7. Lỗi mới: luồng đặt tour chạy ở Zalo (hỏi tour không hiện danh sách, chọn sai ngày, nuốt SĐT nên không báo nhân viên), câu viết sẵn "chưa có tour X tháng Y" hiểu sai câu khách trả lời nhân viên, gợi ý tour khởi hành ngay hôm đó, thẻ tour lạc đề. Chưa có hội thoại thật nào sale trả lời trong chatadmin. Chi tiết ở `docs/thu-chatbot-voi-tin-zalo.md` mục "Lần 3". Không đổi code, không có migration.
- 2026-11-19: sửa chatbot (`D:\ChatBot`, repo riêng, chưa commit) theo lần thử 3 và các quyết định của chủ dự án: Zalo/Facebook vẫn tư vấn, gọi khách theo tên kênh, nhưng không chạy luồng đặt tour, khách muốn đặt thì báo nhân viên (sale chủ động nhắn); chỉ gợi ý tour khởi hành từ 3 ngày sau; tin có số điện thoại kèm câu hỏi thì báo nhân viên và AI vẫn trả lời; nhận số nước ngoài (+61); nhân viên vừa hỏi hoặc câu nhiều nơi / ngày thì không dùng câu viết sẵn. Chạy lại: bộ mới Đúng 13 → 20, Sai 7 → 1; bộ cũ Sai 9 → 7. Ngày 2026-11-20 thêm: khách nêu ngày đi dưới 3 ngày nữa thì báo nhân viên (không gợi ý tour khác); khách nói "đăng ký / book / giữ chỗ / chốt" không kèm chữ "tour" trên Zalo/Facebook cũng báo nhân viên. Test chatbot: 632 → 636, 4 test hỏng đều về tour Dubai / Istanbul (dữ liệu tour: Dubai chỉ còn ngày đã qua, Istanbul khởi hành 22/11 bị quy tắc 3 ngày ẩn), không phải lỗi code. Không đổi code trang quản trị, không có migration. Chủ dự án nói rõ "đơn tạm → booking thật trên benthanhtourist.com" là việc làm sau (đã ghi `docs/roadmap.md`).
- 2026-11-20: sticker (tiếp phần Codex làm ở commit 2a6b998). Gửi sticker sang Zalo thật bị `-200 Send message failed`: sửa theo SDK chính thức của Zalo (luôn có `text`, thử v3 `/cs` rồi v2.0 `/oa/message`), cả hai bị từ chối thì gửi khung đầu dạng PNG. Thêm **tệp sticker** (trang Kho sticker tạo / đổi tên / ẩn tệp, chuyển sticker giữa các tệp; bảng chọn trong chat chia tab theo tệp). **Có migration** `20261120023150_sticker_packs` (thêm bảng `sticker_packs`, cột `stickers.packId`, không có DROP). Chưa thử gửi lại sang Zalo thật, chưa bấm thử giao diện trên trình duyệt.
- 2026-11-20: Nhu cầu tour (Digital), bảng **Theo địa điểm** trước chỉ hiện 10 địa điểm đầu, không có phân trang: nay phân trang 10 dòng/trang (backend đã hỗ trợ `skip`/`total` sẵn), tiêu đề ghi tổng số địa điểm, xuất CSV lấy toàn bộ địa điểm thay vì chỉ trang đang xem. Chỉ frontend, không có migration.
- 2026-11-20: Sticker sang Zalo vẫn -200 sau bản `47cdae6`. Sửa lần 2 theo nghiên cứu thư viện v3: bỏ API v2.0 (Zalo dừng từ 2023), tin GIF không có `text` (chữ gửi tin riêng), thử `attachment_id` rồi `url` qua route công khai có chữ ký `GET /stickers/:id/gif`, cuối cùng mới gửi PNG tĩnh; log ghi cách nào được. Không có migration. Chạy thật: cả 2 cách vẫn -200, khách nhận PNG tĩnh.
- 2026-11-20: Kho sticker nhận thêm file `.gif`, giữ nguyên GIF gốc (≤ 512 px) để gửi sang Zalo thay vì GIF tự đổi từ WebP; gửi Zalo thử thêm bản GIF nhỏ 240 px trước khi gửi PNG. Không có migration. **Chưa thử trên Zalo thật.** Chi tiết ở `docs/stickers.md`.
- 2026-11-18: thử chatbot bttAI với 10 khách Zalo thật (58 lượt, gộp tin khách nhắn liên tiếp), báo cáo ở `docs/thu-chatbot-voi-tin-zalo.md`. Trang công khai `/xoa-du-lieu` (hướng dẫn xoá dữ liệu, chưa commit). Không có migration.
- 2026-11-18: sửa kết nối Facebook: chạy thật báo lỗi 100 (cần `pages_read_engagement`) ở bước kiểm tra token, nay kiểm bằng `debug_token` (App ID + App Secret), kiểm luôn loại token, đúng Trang, đủ quyền `pages_messaging`, `pages_manage_metadata`; hộp kết quả không tràn ngang. Mọi hộp thoại bấm ra ngoài (nền mờ) là đóng, so theo toạ độ. Không có migration.
- 2026-11-18: **nối Facebook Messenger**: webhook `GET/POST /webhooks/facebook`, gửi trả lời, hồ sơ khách, ghi tin trả lời trên Meta Business Suite; hộp kết nối thêm ô App ID, lưu xong tự kiểm tra kết nối (vòng xoay, hộp báo thành công/thất bại từng bước), tự đăng ký webhook và Trang; thẻ Facebook hiện "Đã kết nối" sau khi kiểm tra thành công; khung chat nhắc khung 24 giờ. API mới `POST /channel-settings/facebook/test`, `GET /channel-settings/facebook/status`. Không có migration.
- 2026-11-17: mọi bảng 10 dòng một trang; biểu đồ Thống kê có nút phóng to (hộp gần toàn màn hình), bấm cột/điểm/ô/dòng xem chi tiết đúng mốc (danh sách đơn hoặc hội thoại), mỗi thẻ có nút "Xuất file Excel (.csv)"; bảng Chi tiết đơn đặt tour: mã đơn rút gọn 10 ký tự, cột Nền tảng có lọc, dòng tổng doanh thu và tỷ trọng; chốt tour xong mở Thống kê thấy ngay (xoá bộ nhớ tạm khi đơn đổi); bấm ra ngoài đóng hộp tài khoản; thanh bên rộng hơn; khung chat ẩn nhãn trạng thái khi mở cột thông tin khách; tạo tài khoản và đặt lại mật khẩu hiện nội dung đăng nhập để sao chép, đặt lại mật khẩu tự sinh 12 ký tự; xoá voucher (đang thử, xem Lưu ý trước khi bàn giao); máy chủ khởi động tự lấy tin Zalo 30 ngày. API mới `GET /stats/detail`, `DELETE /vouchers/:id`; `/stats/orders` thêm `channel`, `from`, `to`, 10 đơn/trang. Không có migration.

Lệnh cập nhật VPS chuẩn (migrate an toàn kể cả khi không có gì mới):

```
cd /opt/btt-chat-admin && git pull && cd deploy
docker compose -f docker-compose.yml -f docker-compose.test.yml up -d --build backend web
docker compose run --rm backend ./node_modules/.bin/prisma migrate deploy
docker compose restart backend
```
- 2026-11-20: Sticker sang Zalo, hướng sticker có sẵn của Zalo: bảng `stickers` thêm cột `zaloStickerId` (**migration `20261120070202_sticker_zalo_id`**, chỉ thêm cột); tin khách gửi sticker vào OA hiện kèm "[Mã sticker Zalo: …]"; Kho sticker có ô "Mã sticker Zalo" cho mỗi sticker (admin); gửi sang Zalo bằng mã, lỗi thì rơi về GIF. **Chưa thử trên Zalo thật.** Chi tiết ở `docs/stickers.md`.
- 2026-11-23: **Đã chạy thật:** gắn mã sticker Zalo cho sticker trong Kho rồi gửi, Zalo OA nhận mã và khách thấy sticker của Zalo (cử động). Lỗi nhỏ: trang hiện 2 tin (ảnh động trong kho + tin Zalo báo lại có dòng mã). Sửa: tin Zalo báo lại sticker bị bỏ qua khi trang vừa gửi ảnh động cho khách trong 2 phút (`ingest.oaGui`, `laTinSticker`). Không có migration. Chưa thử lại trên Zalo thật.
- 2026-11-23: Kho sticker: chọn nhiều file thì mở hộp thoại **thêm hàng loạt**: xem trước từng sticker, ô "Mã sticker Zalo" cho từng cái, hoặc dán cả danh sách mã (mỗi dòng một mã, điền theo thứ tự tên file), chọn tệp, rồi tải lên; một file lỗi không làm dừng cả lượt (báo cuối). API `POST /stickers` nhận thêm `zaloStickerId`. Không có migration. Chatbot (repo `D:\ChatBot`, chưa commit): khách đang đặt tour X mà hỏi tour Y thì được hỏi 3 hướng (tư vấn tour mới / đặt tiếp X / huỷ X), xem `.claude/rules/integrations.md`. Chưa thử trên Zalo/app thật.
- 2026-11-23: đánh giá chatbot bằng 160 câu (100 của chủ dự án + 60 bổ sung), xem `docs/danh-gia-chatbot-160-cau.md`: 76/160 câu trả lời "chưa có thông tin" (thiếu dữ liệu chính sách, cần chủ dự án cung cấp). Sửa trong `D:\ChatBot` (repo riêng, chưa commit): "chủ nhật" không còn bị hiểu là Nhật Bản, "30 ng" tính là đoàn đông, câu hỏi thông tin / "hỏi thêm" / khách sạn lẻ không còn mở nhầm luồng đặt tour. Không đụng trang quản trị.
- 2026-11-23 (chiều): chatbot lấy chính sách (cọc, huỷ/hoàn tiền, thanh toán, giá bao gồm / không bao gồm, tip, phụ thu phòng đơn, độ tuổi, visa) từ API chi tiết từng tour khi khách hỏi, thay vì trả "chưa có thông tin" (module `chinh_sach_tour.py` trong `D:\ChatBot`, chưa commit; sửa cả câu lệnh nền `rules.py`). Tour trong nước chung một chính sách, tour nước ngoài mỗi tour một khác nên lấy theo từng tour. Chưa chạy thật trên app/web; xem `docs/danh-gia-chatbot-160-cau.md`.
- 2026-11-25: mục API tour không có dữ liệu (ăn chay, dị ứng, số người trong đoàn, trả góp, quẹt thẻ, SIM, wifi, chuyển suất, bà bầu, đổi ngày vì ốm, khẩn cấp ban đêm, giảm giá nhóm, Early Bird, thẻ thành viên, mã giảm giá, gift voucher) thì chatbot báo nhân viên (Liên hệ) và nói "mình sẽ liên hệ nhân viên tư vấn... trong lúc chờ bạn cứ hỏi mình vấn đề khác". Backend: `/ingest/inbound` nhận thêm `contactReply` (câu báo thay `DA_BAO_NHAN_VIEN`). Triển khai backend trước chatbot. Không có migration. Không đụng webhook Zalo/Facebook. Chưa chạy thật.
- 2026-11-25: đồng bộ lại dữ liệu tour của chatbot trên máy phát triển (`sync_tours.py`, 66 tour, 128 lượt): trước đó thiếu tour mới (Thổ Nhĩ Kỳ Tết 2027, Alaska Mỹ - Canada). Tour bị ẩn trên web là `is_available = false` trong API (Dubai, Istanbul cũ). Sửa trong `D:\ChatBot`: gộp điểm đến chỉ khác chữ hoa thường ("Vương Quốc Anh" / "Vương quốc Anh"), khách gõ "Mỹ", "USA", "Alaska" ra tour Hoa Kỳ (có cụm loại trừ "Mỹ Tho", "thẩm mỹ"...), test dữ liệu tự bỏ qua địa danh không còn tour. Lần đồng bộ này **không lấy được thể loại tour** (TOUR CAO CẤP...) vì backend NestJS cũ trên mạng nội bộ không truy cập được. 677 test chatbot đạt.
- 2026-11-25: chatbot web đổi sang bong bóng (nút tròn góc phải, khung kiểu Messenger 400px, điện thoại toàn màn hình, số tin chưa đọc), `D:\ChatBot\static\chat.html`; thử bằng trình duyệt tự động ở 1440px và 390px với dữ liệu giả. Chặn câu ngoài lề trước Gemini (`ngoai_pham_vi.py`). 683 test chatbot đạt. Chưa commit, chưa chạy thật.
- 2026-11-26: chatbot có cấu hình chạy trên VPS ở `chatbot.benthanhtourist.com` (repo chatbot: `Dockerfile`, `deploy/docker-compose.yml`, `deploy/nginx-chatbot.conf`, `deploy/HUONG-DAN-DEPLOY.md`), nhúng website bằng `static/widget.js` (chỉ benthanhtourist.com). Sửa để chạy sau nginx: IP khách thật (`TRUST_PROXY`), đồng bộ tour hằng ngày trong chatbot không xoá kho giữa chừng. Đã thử khởi động và đồng bộ trên máy (kho tạm), **chưa build Docker** (máy phát triển không có Docker), chưa chạy trên VPS. Trang quản trị không đổi code. 691 test chatbot đạt.
- 2026-11-26: **Đã chạy thật** chatbot trên VPS ở chatbot.benthanhtourist.com (chủ dự án chụp màn hình khung chat chạy được). Sửa theo phản hồi: mỗi thẻ tour trên web có nút "Đặt tour này" (vào thẳng bước chọn ngày) và "Tư vấn thêm", bỏ nút chung; hiểu tên địa điểm gõ tắt ("tour TLan" trước đó bị trả "chưa có tour đi TLan"). Nhu cầu tour bên trang quản trị cũng nhận các viết tắt này (`dia-diem.ts`). Không có migration. 699 test chatbot, 364 test backend đạt; giao diện thẻ tour mới chỉ thử bằng trình duyệt tự động với dữ liệu giả.
- 2026-11-26: thả biểu cảm, sửa / sao chép / xoá tin, xoá mềm + tab Khôi phục, Nhật ký thao tác, bỏ dòng hướng dẫn; chatbot web hiện tin sửa / thu hồi / biểu cảm. **Có migration** `20261126090000_soft_delete_reactions_activity` (thêm cột, bảng, trigger; không DROP). Cập nhật cả 2 repo; chạy `prisma migrate deploy` trên VPS sau khi build backend.
- 2026-11-27: logo đầy đủ ở thanh bên (bản sáng / tối), thu gọn thanh bên (232px) và bộ lọc kênh (Tất cả, Zalo, Facebook, Web, App), nút theo nguyên tắc TasteSkill (một kiểu nút, góc 8px, không bóng, lún nhẹ khi bấm); tin OA Zalo không đọc được qua API hiện "Chào mừng bạn đến với Official Account BenThanh Tourist trên Zalo". **Có migration** `20261127090000_loi_chao_oa` (chỉ UPDATE chữ tin cũ, không đổi cấu trúc).
- 2026-11-30 (ba53cea + bản sửa nút): gửi quảng cáo đồng loạt (làm lại 3 tab + mẫu dùng chung), bộ nút chung. **Có migration** `20261130090000_broadcasts` và `20261130150000_broadcast_templates` (chỉ thêm bảng). VPS: build lại backend + web rồi `prisma migrate deploy`.
- 2026-12-01: trang Lịch hẹn bỏ nút "Thêm lịch hẹn" (đặt hẹn trong hội thoại từng khách); Gửi quảng cáo tải dần danh sách khách 30 người mỗi lần, Chọn tất cả lấy cả khách chưa tải tới. Không có migration. VPS: build lại backend + web.
- 2026-12-01: chủ đề theo mùa (Mặc định, Mùa đông, Mùa thu, Tết) và 6 kiểu nút A–F, chọn ở Cài đặt hiển thị, lưu trên trình duyệt từng người. Mùa đông: nền xanh băng, thanh bên xanh đêm, tuyết rơi (tắt được), chim cánh cụt, lớp tuyết trên nút chính, băng nhũ dưới thanh tiêu đề. Hội thoại đang mở nổi rõ hơn ở mọi chủ đề. Code ở `frontend/src/seasons.css`, `components/Seasonal.tsx`. Chỉ đổi giao diện, không có migration. VPS: build lại web.
- 2026-12-01: trang Đơn đặt tour mỗi cột (Chờ xác nhận, Đã chốt, Đã huỷ) hiện 5 đơn mới nhất, nút "Phóng to" mở hộp xem toàn bộ đơn của cột (24 thẻ mỗi trang); "Mở hội thoại" mở tab mới; hộp "Khách huỷ" chuyển sang hộp chung. Trang Lịch hẹn nhắc làm lại giao diện: dải 7 ngày, ô số liệu có màu, thẻ hẹn xếp lưới có khối giờ, hẹn quá hạn báo trễ bao lâu, thêm dời "Tuần sau, cùng giờ". Không có migration. VPS: build lại web.
- 2026-12-01: Mùa đông bỏ màu đỏ, màu "gấp" (khách Liên hệ, hẹn quá hạn, nút xoá) đổi sang tím cực quang. Chỉ CSS, VPS: build lại web.
- 2026-12-01: tin Zalo khách gửi liên kết không còn lặp link 2 lần (ghi tiêu đề trang nếu Zalo gửi kèm); ảnh Zalo tải về lưu có thêm User-Agent và thử ảnh thu nhỏ khi link chính lỗi. Khung chat: link bấm được (mở tab mới, chữ rút gọn), ảnh Zalo chưa lưu được thì hiện thẳng từ link Zalo (hết hạn thì báo xem trên Zalo OA), tin cũ dạng "[Khách gửi liên kết: …]" được gộp lại. **Chưa chạy với Zalo thật**: lý do ảnh tải lỗi trên VPS chưa biết, xem log "Không lưu được tệp từ Zalo (tên máy chủ): …". Không có migration. VPS: build lại backend + web.
- 2026-12-01: link trong tin nhắn màu xanh như Zalo, kèm thẻ xem trước (ảnh, tiêu đề, mô tả, tên trang) qua API mới `GET /link-preview?url=` (`link-preview/`, hàm thuần `common/link-preview.ts`): chỉ https cổng 443, chặn IP nội bộ cả sau chuyển hướng, tối đa 512 KB / 5 giây, lưu tạm 6 giờ trong bộ nhớ. Trang không có thẻ og thì chỉ hiện link. Không có migration.
- 2026-12-01: tin liên kết kéo từ lịch sử Zalo (đồng bộ tin cũ) trước chỉ ghi "[Khách gửi link qua Zalo, xem trên Zalo OA]", nay ghi câu khách gõ + link (`links[0].url`). Tin cũ đã lưu được sửa khi admin chạy lại "Đồng bộ tin cũ từ Zalo" (trong 30 ngày). Không có migration.
- 2026-12-01 (sửa tiếp): bản trên chưa sửa được tin link cũ trên VPS (chủ dự án báo). Đọc link rộng hơn (`timLinkTrang`: `links` là chuỗi, mảng hoặc đối tượng; url/href/link; bỏ ảnh thu nhỏ), tin cũ được sửa chữ thì đếm và báo "sửa lại N tin cũ" trong hộp Đồng bộ, đặt `changedAt` để web/app thấy. Log "Lịch sử Zalo tin liên kết: links …" cho biết dạng thật của `links` (chưa kiểm chứng).
- 2026-12-01: hộp "Đồng bộ tin cũ từ Zalo" có vòng chờ khi đang chạy, xong thì tự đóng và báo kết quả ở góc dưới 6 giây (thêm / sửa bao nhiêu tin); lỗi thì giữ hộp, nút "Thử lại".
- 2026-12-01: Mùa đông thêm chim cánh cụt đi dạo dọc mép dưới thanh tiêu đề (`HeaderWalker`, 40 giây một vòng), vì chim ở chân thanh bên bị ẩn khi màn hình thấp hơn 780px. Tắt khi Giảm chuyển động.
- 2026-12-01: chim cánh cụt đi dạo chuyển xuống bờ tuyết ở đáy màn hình như bản thử (`BottomWalker`, chủ dự án yêu cầu), chỉ laptop; bờ tuyết cao 14px, không bắt chuột.
- 2026-12-01: chủ đề **Mùa thu**: nền vàng kem, nút cam đất, thanh bên nâu hạt dẻ, lá phong rơi chéo (`SeasonFall`, tối đa 40 lá, dùng chung công tắc hiệu ứng rơi), dây lá dưới thanh tiêu đề, lá phong nhỏ trên nút chính, sóc quàng khăn đỏ ở chân thanh bên và đi dạo trên đống lá ở đáy màn hình (laptop). Màu "gấp" (Liên hệ, quá hạn, nút xoá) là mận chín vì đỏ lẫn với cam đất. Chỉ đổi giao diện, không có migration. VPS: build lại web.
- 2026-12-01: Mùa thu làm dịu màu (chủ dự án báo chói): cam đất nhạt kiểu gốm nung `#b5653a`, nền kem sữa, thanh bên nâu trầm, lá rơi nhạt và trong hơn, sóc nhạt màu, mận chín dịu hơn. Chỉ CSS / màu, không có migration.
- 2026-12-02: Bỏ khối tên nhân viên ở đáy thanh bên (đã có ở ảnh tròn góc phải trên) để linh vật mùa có chỗ đứng, chừa thêm khoảng trống phía trên bờ tuyết / đống lá. Chỉ giao diện, không có migration.
- 2026-12-02: Thanh bên: **gộp Nhật ký thao tác và Khôi phục** thành một mục "Nhật ký & Khôi phục" (`/activity`, 2 nút chuyển ở đầu trang; `/trash` tự chuyển sang `/activity?tab=trash`). **Kho sticker tạm ẩn khỏi menu** theo yêu cầu chủ dự án (đường dẫn `/stickers` và dữ liệu giữ nguyên; mở lại bằng cách bỏ dấu chú thích ở `NAV` trong `Shell.tsx`, chờ chủ dự án nói). Linh vật thanh bên luôn hiện kèm bong bóng; các mục menu cuộn riêng. Chỉ giao diện, không có migration.
- 2026-12-02: Trang Quản trị tài khoản hiện **ảnh đại diện** của nhân viên (bảng `GET /users` trả thêm `avatarUrl`, trước chỉ hiện chữ cái đầu). Không có migration.
- 2026-12-02: Linh vật mặc định "Bông Hoa Du Lịch" thiết kế từ logo công ty (`HoaLogo` trong `Seasonal.tsx`); linh vật đứng sát đáy thanh bên, menu gọn theo chiều cao màn hình. Linh vật đi dạo **bước bằng chân** (hai chân thay nhau, người nhún nhẹ) thay cho lắc qua lắc lại. Trang **Lịch hẹn nhắc** thêm nút **Tuần / Tháng**, mũi tên sang kỳ trước / sau, lưới cả tháng (xem hẹn tháng sau). Chỉ giao diện, không có migration.
- 2026-12-02: Màn thấp (cao ≤ 720px, laptop): linh vật **dịch sang trái, bong bóng chúc nằm bên phải** và luôn hiện đủ (trước đó bị ẩn). Màn cao giữ bong bóng phía trên. Chỉ CSS (`seasons.css`), không có migration.
- 2026-12-03: chủ đề **Tết Đinh Mùi 2027** (`data-season='tet'`, chọn ở Cài đặt hiển thị): màu theo bản Stitch chủ dự án chọn, đỏ tươi `#C8102E` đổ dần sang `#9E001F`, vàng `#FFC72C`, nền trắng hồng nhạt `#FFF1EE`; thanh bên đỏ, mục đang chọn tô vàng; đèn lồng đỏ xen hoa mai dưới thanh tiêu đề; hoa mai vàng và hoa đào hồng rơi (`SeasonFall`, tối đa 34 cánh, dùng chung công tắc hiệu ứng rơi); nút chính viền vàng có bông mai nhỏ; tin nhân viên đỏ đổ dần; Dê Xuân (`DeXuan`) cầm bao lì xì ở chân thanh bên và đi dạo trên thảm hoa vàng ở đáy màn hình. Có cả bản chế độ tối. Màu "gấp" giữ đỏ như chủ đề Mặc định. Artifact đã cập nhật theo. Chỉ đổi giao diện, không có migration. VPS: build lại web.
- 2026-12-03: nền trang chủ đề Tết (chỉ giao diện, không migration): **sáng** là sáng mùng 1 (hồng kem, hoa văn hoa mai chìm trong khung thoi, cành đào góc trên phải phủ nhẹ mọi trang, cành mai góc dưới phải khung chat, quầng nắng vàng); **tối** là đêm giao thừa (đỏ rượu sẫm, hoa văn vàng chìm, cành đào/mai ánh vàng, 2 chùm pháo hoa). Thanh bên đỏ có hoa văn vàng chìm. Hoạ tiết khung chat gắn vào `.khung-chat` (`InboxPage.tsx`), biến `--tet-canh`/`--tet-giay` trong `seasons.css`. Chưa kiểm tra: màn thấp, 390px, các trang ngoài Hội thoại.
- 2026-12-03: nền chi tiết cho **cả 3 chủ đề mùa** (Tết hoa mai/đào, Mùa đông bông tuyết, Mùa thu lá phong; chỉ giao diện, không migration): cành góc trên phải phủ nhẹ mọi trang, giấy dán tường khung chat (hoa văn trong khung thoi + cành góc dưới phải), cột Hộp thư có hoa văn chìm và cành nhỏ ở đầu, tab đang chọn (`.seg`, `.chip`) gắn một bông nhỏ ở góc (mai vàng / bông tuyết / lá). Sinh bằng một khối CSS cuối `seasons.css` (biến `--mua-canh`, `--mua-giay`, `--mua-list`, `--mua-nu`), thay biến `--tet-*` cũ. Chưa kiểm tra: màn thấp, 390px, các trang ngoài Hội thoại, lúc đang mở một cuộc trò chuyện.
- 2026-12-03 (sửa lại theo góp ý): bỏ hoa văn lặp chạy dưới chữ ở thanh bên và cột Hộp thư vì rối, bị đè. Thanh bên: quầng sáng ở đầu + dải bông nhỏ dọc mép phải + mục đang chọn gắn một bông ở góc. Cột Hộp thư: phần đầu có nền riêng và dải hoa/tuyết/lá ở đáy (biến `--mua-head`), cành lớn chỉ nằm ở vùng trống dưới danh sách. Khung chat vẫn giữ giấy dán tường. Chưa kiểm tra màn thấp, 390px.
- 2026-12-03: **pháo hoa chủ đề Tết** (`PhaoBong` trong `components/Seasonal.tsx`, gắn ở `Shell.tsx`; chỉ giao diện, không migration): cứ 5-10 giây một quả pháo bay lên rồi nổ ở chỗ ngẫu nhiên nửa trên màn hình (30% có thêm quả thứ hai), hai kiểu nổ (chùm tròn, cúc hai vòng), màu sáng/tối riêng. Chung công tắc hiệu ứng rơi ở Cài đặt hiển thị, tự tắt khi Giảm chuyển động, dừng khi tab ẩn. Đã chụp thấy nổ ở bản sáng; bản tối thấy pháo bay lên nhưng chưa chụp được lúc nổ.
- 2026-12-03: **giảm tải CPU cho hiệu ứng rơi** (`SeasonFall`, chỉ giao diện): dừng vẽ khi cửa sổ mất tiêu điểm hoặc 60 giây không thao tác (khung cuối giữ nguyên, có thao tác là chạy lại); máy yếu (≤4 nhân CPU hoặc ≤4 GB RAM) giảm còn 60% số hạt và 20 khung/giây; pháo hoa không bắn khi cửa sổ không có tiêu điểm. Chỉ kiểm tra kiểu và build, chưa đo CPU thực tế.
- 2026-12-03: **hiệu ứng định kỳ cho Mùa đông và Mùa thu** (`DotGio` trong `components/Seasonal.tsx`, gắn ở `Shell.tsx` cạnh `PhaoBong`; chỉ giao diện, không migration): cứ 5-10 giây một lần ở chỗ ngẫu nhiên. **Mùa thu:** cơn gió cuốn đàn lá (14-19 chiếc) lướt ngang màn hình theo đường lượn sóng. **Mùa đông:** vì sao băng lướt chéo, để lại vệt và các chớp sao 4 cánh (30% có thêm một sao). Tết vẫn là pháo hoa; Mặc định không có. Chung công tắc hiệu ứng, Giảm chuyển động, dừng khi tab ẩn hoặc mất tiêu điểm. Đã chụp thấy cả hai ở bản sáng; chưa xem bản tối, màn nhỏ.
- 2026-12-04: **sửa khung chat theo báo cáo của chủ dự án** (không migration). (1) Sticker Zalo hiện trơn, không khung, không nền trắng; dòng "Mã sticker Zalo" thu nhỏ bên dưới. (2) Menu "⋯" của tin gần đáy (tin cuối) mở lên phía trên, không còn bị khung cuộn và ô soạn tin che. (3) Tệp PDF hiện thẻ như Zalo (biểu tượng PDF, tên, dung lượng, "Xem tệp tin"), kể cả tin cũ dạng "[OA gửi tệp "…": link]" khi máy chủ chưa tải được tệp (`lib/zalo-tin.ts`, `MessageBubble.tsx`). (4) Thu hồi tin trên Zalo: `common/zalo.ts` `phanTichThuHoi` + `IngestService.zaloThuHoi` đổi chữ thành "Tin nhắn đã được thu hồi", giữ dòng tin, gỡ tệp khỏi tin. **Tên sự kiện thu hồi của Zalo chưa kiểm chứng** (không tra được tài liệu): nhận rộng mọi sự kiện có chữ recall/undo/revoke/withdraw/delete; chưa chạy thật, cần thu hồi một tin trên Zalo rồi xem log VPS ("Sự kiện thu hồi tin" hoặc "Bỏ qua sự kiện Zalo: <tên>"). Đã chạy typecheck, test Zalo (55 đạt); chưa mở trình duyệt xem giao diện, chưa build.
