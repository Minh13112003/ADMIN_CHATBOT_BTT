# Việc chưa làm

## Cần để chạy thật
- **Ảnh/PDF ở App Mobile và Zalo Mini App:** backend, trang quản trị, chatbot và web chat đã xong. Còn: app hiện ảnh/PDF nhân viên gửi (gọi `/chat/updates?tep=1`, đọc `attachment`), nút gửi ảnh từ app (`POST /chat/attachment`, multipart `file` + `message`), dòng nhắc không gửi giấy tờ tuỳ thân.
- Dọn file cũ trong Storage (đường dẫn theo tháng `YYYY-MM/`): chưa có việc tự xoá. Cần chốt thời hạn giữ file với công ty.
- Thông báo cho khách khi nhân viên nhắn lúc khung chat đang đóng (hiện lần mở sau mới thấy).
- Chọn nơi triển khai và tên miền, đặt `COOKIE_DOMAIN`.
- Xác nhận với công ty: giờ làm việc (`WORK_HOUR_*`), tỷ giá, nội dung quy tắc mặc định.

- **Sửa / thu hồi tin, biểu cảm ở App Mobile** (2026-11-26): `/chat/updates` đã trả `changes` (`id` tin nhân viên, `ma_tin` câu khách, `deleted`, `text` + `edited`, `reactions`). Còn: app lưu `id` tin nhân viên, áp `changes` (thay chữ + "Đã chỉnh sửa", đổi thành "Tin nhắn đã được thu hồi", hiện emoji). Muốn gắn biểu cảm vào câu khách thì `/chat` cũng cần trả `ma_tin` như `/web/chat`.
- **Zalo: kiểm chứng tin truyền thông** (gửi quảng cáo đồng loạt, `/v3.0/oa/message/promotion`, mẫu `promotion` gồm banner/header/text) khi chạy thật; lỗi thì ghi riêng từng khách ở chi tiết lần gửi.
- **Zalo: kiểm chứng API thả biểu cảm** (`sender_action.react_icon`, mã `/-strong`, `/-heart`, `:>`, `:o`, `:-((`, `:-h`) khi chạy thật; nếu Zalo báo lỗi, sale sẽ thấy cảnh báo "chưa gửi được sang Zalo".

## Việc còn nợ: thanh toán (chủ dự án ghi 2026-11-16)
- Tích hợp API thanh toán: khách chốt tour xong chuyển khoản cọc 50%. Hiện sale tự bấm "Đã cọc" / "Đã thanh toán" ở đơn đặt từ app (cột Đơn tour). Khi có API thì đơn tự chuyển Đã cọc khi nhận tiền cọc, Đã thanh toán khi đủ tiền.
- Thông báo đẩy Firebase cho app (chủ dự án để sau): backend đã lưu `app_accounts.fcmToken`, chưa gửi.

## Việc còn nợ: tài khoản đoàn / doanh nghiệp (chủ dự án để sau, ghi 2026-12-31)
- **Ý chủ dự án:** sale tạo tài khoản đoàn; người đứng ra đặt là trưởng đoàn và vẫn có tài khoản riêng; các thành viên trong danh sách Word trưởng đoàn gửi (họ tên, SĐT) được thêm tài khoản hàng loạt và thấy tour đoàn trong lịch sử tour; mốc hạng của đoàn cao gấp đôi mốc cá nhân.
- **Góp ý đã gửi, chưa chốt:** x2 vẫn chưa đủ (đơn 1 tỷ lên thẳng Ruby), khuyên x10 hoặc x5; trưởng đoàn dùng một lần đăng nhập vì tên đăng nhập = SĐT, thêm mục "Đoàn của tôi"; hồ sơ đoàn thuộc công ty, đổi được trưởng đoàn; điểm chỉ cộng cho đoàn; thành viên không thấy tổng tiền và SĐT người khác; sale xem lại danh sách trước khi tạo; cấp mật khẩu khi thành viên cần thay vì gửi cả danh sách.
- **Cần chốt trước khi làm:** hệ số mốc hạng; cách cấp mật khẩu. Có migration và cần bản app mới.
- Hiện đơn khách tự đặt trong app (tối đa 50 người lớn) vẫn cộng đủ điểm cho một tài khoản.

## Chờ chủ dự án quyết định
- Cùng SĐT, tên khác hẳn: đang yêu cầu nhập lại.
- Doanh thu Zalo, Facebook: đang để sale nhập khi chốt.
- Lưu vĩnh viễn tên và SĐT: nên hỏi pháp chế công ty, thêm câu thông báo ở khung chat web.


## Nhu cầu tour (Digital): còn lại

- Đã làm (11/11/2026): chỉ đếm tour sale ghim (đã bỏ thẻ tour chatbot gửi vì bot gợi ý không đúng ý khách), tab Theo địa điểm / Theo tour chi tiết, hộp "Thống kê tour" theo Stitch "Nhu cầu tour (Digital) — Chi tiết tour & Modal Thống kê tour". Gộp theo tên tour bỏ dấu; địa điểm lấy từ danh mục website, không có thì đoán từ tên ("Du Lịch Trung Quốc: ...").
- Các câu SQL của trang này (gộp 2 nguồn, biểu đồ 7 ngày, top sale gắn) chưa chạy trên database thật, cần thử sau khi triển khai.
- Đơn "Đã chốt" của một tour đếm theo tên tour trùng khớp; đơn nhập tên khác (đơn cũ nhập tay) không được tính.
- Mẫu tour trong ô trả lời nhanh (tab "Tour") để sau.

## Để sau: tour riêng của phòng Inbound

Chủ dự án xác nhận 11/11/2026: Inbound sẽ có tour riêng, không có trên benthanhtourist.com. Hiện hộp Chốt tour chỉ chốt được tour có trên website (giá lấy từ API). Tạm thời chỉ tách 2 vai trò / phòng (FIT, Inbound), cách chốt tour riêng của Inbound (nguồn danh mục, ai nhập giá) chủ dự án sẽ nói chi tiết sau. Chưa làm gì thêm cho tới lúc đó.

## Nợ: nhận diện khách quan tâm tour từ tin Zalo và Facebook (chờ tích hợp)
- **Chờ:** chủ dự án nối Zalo OA và Facebook (skill `add-channel`) rồi đổ dữ liệu về để thử. Chưa làm gì trong lúc chờ.
- **Vì sao cần:** Zalo và Facebook chỉ có sale nhắn tay, không có bttAI nên không có thẻ tour. Trang Nhu cầu tour (`/tour-interest`) hiện chỉ đếm theo thẻ tour bot gửi (Web, App), nên khách hỏi trên Zalo/Facebook chưa hiện.
- **Việc phải làm:** bảng sự kiện "khách quan tâm tour" ghi lúc tin về (nguồn: thẻ / từ khoá / AI, độ chắc chắn, mã tin); nhận diện từ khoá trong tin khách theo danh mục tour; Digital đánh dấu tour chiến dịch (ví dụ Thái Lan mới) và khai báo cách gọi khác; sau cùng mới tính AI đọc ngữ cảnh.
- **Danh mục tour:** lấy từ API benthanhtourist.com. Có mã tour và ngày khởi hành, **không có ngày đăng**, nên "tour mới" phải tính theo lần đầu tour xuất hiện hoặc do Digital đánh dấu tay.
- **Quy tắc:** tin chung chung ("muốn đi Thái Lan") không gán cho tour cụ thể, chỉ ghi ở mục quan tâm điểm đến. Nhận diện không chắc thì hiện "có thể quan tâm" cho Digital duyệt.
- **Lưu ý khi chạy quảng cáo:** Zalo và Facebook giới hạn gửi tin chủ động ngoài khung thời gian hoặc khi khách chưa đồng ý; chưa có SĐT thì chưa chạy theo số.
- **Đã xong từ trước:** giao diện danh sách khách, đoạn tin, mở tin nhắn gốc ở tab mới (`/inbox?c=&m=`), phạm vi theo phòng ban.

## Nợ: nối Facebook Messenger (chủ dự án để mai làm, ghi 2026-11-17)
- **Đang kẹt ở bước 1:** chủ dự án đăng ký tài khoản Meta for Developers (developers.facebook.com) nhưng bước nhập email báo "Không thể gửi email. Vui lòng thử lại sau" với mọi email (máy chủ Facebook trả `success: false`). Nghi tài khoản bị tạm chặn gửi mã vì bấm gửi lại mã OTP 2-3 lần. Hướng xử lý: chờ khoảng 24 giờ rồi thử lại, chỉ bấm gửi một lần; không được thì nhờ đồng nghiệp tạo ứng dụng rồi thêm chủ dự án làm admin ứng dụng; đã soạn sẵn nội dung gửi báo cáo cho Meta.
- **Các bước còn lại:** tạo ứng dụng loại Business có sản phẩm Messenger; lấy ID Trang, App Secret, Page access token; nhập ở trang Kênh kết nối (đã có ô nhập, lưu mã hoá); khai báo webhook sau khi máy chủ có phần nhận tin; nhắn thử bằng tài khoản có vai trò trong ứng dụng; chuyển ứng dụng sang chế độ Live cho khách thật (có thể phải qua Meta duyệt quyền và xác minh doanh nghiệp, chưa kiểm chứng tài liệu chính thức).
- **Cập nhật 2026-11-18:** chủ dự án đã nối thành công ở chế độ thử (token từ tài khoản có toàn quyền Trang). Còn: gửi **Xét duyệt ứng dụng** cho `pages_messaging` và `pages_manage_metadata` (cần video quay màn hình, mô tả cách dùng, link chính sách quyền riêng tư; có thể bị đòi xác minh doanh nghiệp), chuyển ứng dụng sang Live, và thay token bằng token Người dùng hệ thống (xem Lưu ý trước khi bàn giao).
- **Cập nhật 2026-12-09:** chủ dự án báo Meta đã duyệt ứng dụng. Còn: kiểm tra ứng dụng đã ở chế độ Live, nhắn thử bằng một tài khoản ngoài ứng dụng, thay token bằng token Người dùng hệ thống; có thể xin thêm Business Asset User Profile Access để lấy ảnh đại diện khách (mục dưới).
- **Còn lại sau khi chạy thật:** thẻ `HUMAN_AGENT` để nhân viên trả lời trong 7 ngày (cần Meta duyệt); chatbot bttAI trả lời trên Messenger.

## Nợ: quản lý bài viết Zalo giống trang Zalo OA (chủ dự án ghi 2026-12-09)
Trang OA có sẵn các chức năng sau, chủ dự án muốn có trong trang này (chưa làm, chưa biết API Zalo nào hỗ trợ, cần đối chiếu tài liệu chính thức):
- Menu mỗi bài (đã làm 2026-12-09: Xem, Sửa, Xoá ở nút Thao tác của bảng số liệu; còn lại): Sao chép bài viết, Lấy URL bài viết, Tracking link, Tắt bình luận, Quảng cáo bài viết.
- Cột số liệu: lượt xem, lượt thích, bình luận, chia sẻ; ngày xuất bản; trạng thái "Đã xuất bản".
- Hạn mức xuất bản: OA đang hiện "Đã xuất bản 2/15 nội dung, thiết lập lại ngày 28/12/2026". Soạn bài, cho hiện bài phải tính hạn mức này.
- Lọc: tìm kiếm bài viết, chọn trạng thái, lọc theo thời gian.

## Về sau
- Zalo OA, Facebook: skill `add-channel`.
- **Ảnh đại diện khách Facebook (ghi 2026-11-19):** Meta chỉ cho đọc ảnh/tên khách qua mã khách (PSID) khi ứng dụng có tính năng **Business Asset User Profile Access** (Advanced Access, qua App Review); chế độ thử bị từ chối ("Unsupported get request"), tên đang lấy được qua `/me/conversations?user_id=`. Xin tính năng này sau khi các quyền nhắn tin đã được duyệt, kèm video cho thấy ảnh khách trong Hộp thư. Tới lúc đó hộp thư hiện chữ cái đầu của tên.
- **Đơn tạm → booking thật trên benthanhtourist.com (ghi 2026-11-19, làm sau):** chủ dự án muốn đơn "Chờ xác nhận" trong database này là đơn tạm; khi sale chốt trên trang quản trị thì gọi API đặt tour của benthanhtourist.com để tạo booking thật. Hiện chốt đơn chỉ lưu ở database này, chưa gọi API nào. Cần tài liệu API đặt tour của benthanhtourist.com trước khi làm.
- Phân quyền chi tiết hơn ngoài chức năng admin khoá/mở tài khoản và đặt lại mật khẩu.
- Chế độ tối.
