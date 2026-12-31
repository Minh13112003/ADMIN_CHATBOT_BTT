# Quy tắc nghiệp vụ (chủ dự án đã chốt)

## Vai trò
- **Không có đăng ký công khai.** Chỉ `ADMIN` tạo tài khoản.
- `ADMIN` (đổi ngày 2026-11-06) dùng giao diện giống hệt sale (hội thoại, khách hàng, mẫu nhanh, nhắn tin), thêm 2 mục chỉ admin thấy: **Thống kê** và **Quản trị** (tạo tài khoản). Admin không được chia khách tự động và không có công tắc "Đang trực".
- `SALE` nhắn với khách, **không** xem được thống kê (backend trả 403, frontend ẩn mục). Mặc định route cho cả `SALE` và `ADMIN`; route chỉ admin phải ghi `@Roles(Role.ADMIN)`.
- Admin có thể khoá/mở khoá tài khoản và đặt lại mật khẩu. Khoá tài khoản ngắt socket, tắt đang trực và trả khách `CONTACT`/`PENDING` về hàng chờ chia lại. Admin không tự khoá, không khoá admin cuối cùng, không đặt mật khẩu cho admin khác.
- Admin đầu tiên tạo bằng `pnpm --filter backend create-admin <email> '<mật khẩu>'`. Mật khẩu không lưu trong `.env`.
- Từ 2026-11-17 admin toàn quyền tạo được admin toàn quyền khác ở trang Quản trị tài khoản (không gắn phòng ban). Admin phòng không tạo được.

## Trạng thái hội thoại
`CONTACT` Liên hệ (đỏ, gấp nhất, luôn ghim đầu), `UNREAD` Chưa xem, `READ` Đã xem, `PENDING` Chờ xử lý, `CLOSED` Đã chốt.

- Chỉ khi khách **muốn gặp nhân viên** mới ping lên admin. Câu như "nhân viên hướng dẫn có đi cùng không" không tính. Danh sách cụm từ ở `common/text.ts`, khớp với `TU_KHOA_CAN_NHAN_VIEN` của chatbot; chatbot có thể tự gửi cờ `wantsHuman`.
- **Tin chào bán dịch vụ** (chủ dự án yêu cầu 2026-12-28, `common/quang-cao.ts`): tự gắn nhãn **Quảng cáo**, không thành Liên hệ dù có chữ "tai nạn", "cấp cứu" hay chatbot gửi `wantsHuman`, không tính địa điểm quan tâm. Phải đủ hai dấu hiệu (tự giới thiệu bên bán + lời chào mời) và không có dấu hiệu khách mua tour; nghi ngờ thì vẫn báo nhân viên. Xét từng tin: hội thoại đã có nhãn mà khách đòi gặp nhân viên thì vẫn báo. Sale gắn nhãn này bằng tay thì Liên hệ thành Đã xem.
- **Tắt báo cần nhân viên** (chủ dự án yêu cầu 2026-12-31, `common/tat-bao.ts`): nút "Tắt báo" ở thanh Cần làm và menu ⋯, bắt buộc chọn lý do (quảng cáo, nhận diện sai, tin rác, đã liên hệ kênh khác, trùng, khách thôi, khác + ghi rõ). Hội thoại thành Đã xem, ghi log nội bộ và nhật ký thao tác. Ba lý do đầu là báo nhầm nên không tính vào số Liên hệ của thống kê. Khách đòi gặp lại thì vẫn báo.
- Nhân viên trả lời xong thì Liên hệ chuyển thành Chờ xử lý.
- Chuyển sang Đã chốt qua hộp Chốt tour (`close`), vì đây là nguồn số doanh thu. Đổi ngày 2026-11-11: sale chỉ chọn tour, ngày khởi hành (mã đợt), số khách, voucher; **sale không sửa được giá**. Backend lấy giá/người của ngày khởi hành từ API tour, nhân số khách, trừ voucher (`tours/pricing.service.ts`). Từ 2026-11-16 sale nhập riêng người lớn (100%), trẻ em 2-11 tuổi (80%), em bé dưới 2 tuổi (40%). Tab "Theo mã đơn" xác nhận đúng đơn chatbot; đợt không còn trên website thì giữ giá/người lúc khách đặt. Mở lại hội thoại thì đơn bị đánh dấu `voidedAt`, không còn tính.

## Đơn đặt tour (chốt ngày 2026-11-06)
- Khách tự đặt qua chatbot: đơn **Chờ xác nhận** (`PENDING`), chưa tính doanh thu, hội thoại Chờ xử lý và được chia cho một sale. Sale gọi khách rồi **xác nhận đúng đơn đó** (sửa số người, tiền nếu khách đổi), không tạo đơn mới, để không tính doanh thu hai lần. Khách không đi nữa thì bấm Khách huỷ.
- BE Mobile báo booking `PAID` / `ONGOING` / `COMPLETED` thì đơn tự thành Đã chốt; `CANCELLED` / `REFUNDED` thì đơn huỷ dù sale đã chốt. Quy tắc ở `common/deals.ts`.
- Danh mục tour lấy từ API benthanhtourist.com qua backend, lưu tạm 1 giờ (`tours/tour-catalog.service.ts`, xem `docs/tour-api.md`). API không có tìm theo mã đợt nên backend tải chi tiết các tour cùng phần đầu mã rồi so đúng mã. Phần đầu mã như `A06.FIT.TW` không duy nhất, nên không dùng để nhận ra tour. Địa điểm của tour = thể loại ít tour nhất chứa nó.

## Voucher (chốt ngày 2026-11-11)
- Chỉ `ADMIN` và `DEPT_ADMIN` (admin chi nhánh) tạo, sửa, tạm khoá; admin phòng chỉ thấy voucher của phòng mình. Xoá voucher (mở 2026-11-17 để thử): admin toàn quyền xoá mọi voucher, admin phòng xoá voucher của phòng mình; đơn đã dùng vẫn giữ mã và số giảm. Quy tắc khi bàn giao (chỉ người tạo xoá, admin toàn quyền không thấy mã) ở mục "Lưu ý trước khi bàn giao" của `docs/trang-thai-tinh-nang.md`. Sale nhập mã khi chốt, mã dùng được cho mọi sale.
- Hai loại: giảm số tiền, hoặc phần trăm có mức trần. Phạm vi: một tour, một địa điểm, mọi tour. Giảm **một lần trên tổng đơn**, không nhân theo khách, không quá tổng đơn (giả định, chưa hỏi lại chủ dự án). Quy tắc ở `common/vouchers.ts`.
- Số lần đã dùng đếm từ đơn `CONFIRMED` không `voidedAt`; mở lại hội thoại thì voucher được trả lượt.
- **Theo hạng** (chốt 2026-11-16): voucher có thể chỉ cho khách app **đúng** một hạng (không dùng cho hạng cao hơn hay thấp hơn), và giới hạn số lần mỗi khách mỗi tháng (giờ VN, đếm đơn đã chốt trong tháng + đơn app chờ xác nhận). App chỉ hiện voucher khách đang dùng được. Khách chưa có tài khoản app thì không có hạng. Chốt có voucher khoá theo voucher (`pg_advisory_xact_lock`) để không vượt số lần tối đa.

## Tour quan tâm (chốt ngày 2026-11-11)
- Cách gắn chính (đổi ngày 2026-11-11): bấm icon ghim trên từng tin trong khung chat, hộp hiện ra chỉ còn bước chọn tour (gõ tên hoặc mã). Tab Tour quan tâm chỉ xem lịch sử và gỡ nhãn, không còn nút gắn (đổi 2026-11-12).
- Sale gắn nhãn tour quan tâm ở cột thông tin khách, mỗi nhãn ghim đúng một tin (không ghim log nội bộ). Gắn theo **tour**, không theo ngày khởi hành. Cùng tour gắn lại sau là nhãn mới "Lần 2". Ai trong nhóm sale cũng gắn, gỡ được; có log nội bộ. Digital chỉ xem. Trang Nhu cầu tour không đếm thẻ tour chatbot gửi (chốt 2026-11-11).
- **Địa điểm khách tự hỏi** (chốt 2026-11-13): máy đọc tin của khách, nhận ra địa điểm kể cả viết tắt, tên gọi khác, sai chính tả 1 ký tự ("tour TQ", "tour Tàu", "tour Trung" là Trung Quốc; danh sách ở `common/dia-diem.ts`). Mỗi khách mỗi địa điểm tối đa 1 lượt mỗi ngày (giờ Việt Nam), giữ tin đầu tiên trong ngày. Bảng `place_interests`. Ở trang Nhu cầu tour, chế độ **Theo địa điểm gộp chung** với nhãn sale ghim thành một số. Hỏi 2 nơi trong một ngày thì mỗi nơi 1 lượt. Tin chatbot ghi thẳng database khi backend ngừng không được nhận diện ngay, nhưng "Quét tin nhắn cũ" (admin, trang Nhu cầu tour) và "Đồng bộ tin cũ từ Zalo" quét lại theo đúng ngày của từng tin.
- Bảng **Theo địa điểm** (đổi 2026-11-13): không hiện tour con, chỉ lượt hỏi, số khách, phần trăm trên tổng lượt; "Xem thống kê" mở danh sách tin nhắn đã được tính (mọi kênh), có link mở đúng tin.
- Bảng **Theo tour chi tiết** xếp được theo khách quan tâm, doanh thu, hoặc **số đơn đã chốt** (đơn `CONFIRMED`, không `voidedAt`); tour đã bán mà chưa ai ghim vẫn hiện.

## Vé máy bay (chủ dự án yêu cầu 2026-12-31)
- Sale **không nhập tay** (đổi cùng ngày): menu ⋯ → "Vé máy bay của khách", dán ảnh, chọn PDF / Word (.docx) / Excel (.xlsx) hoặc dán link Google Docs, Sheets, OneDrive; máy chủ tự đọc, sale đối chiếu bản gốc rồi bấm Gửi một lần. Chỉ sửa ô máy đọc thiếu hoặc sai. Đọc **ngay trên máy chủ, không gửi vé cho AI** (chủ dự án chốt; `common/doc-ve.ts`, `ticket-reader.service.ts`, Tesseract). Không phải vé máy bay, hoặc file gộp từ 3 mã đặt chỗ, thì từ chối.
- **Vé nằm trong đúng đơn tour khách đã đặt**, không tách thành mục riêng ở Tài khoản của app (chủ dự án chốt 2026-12-31). Máy chọn sẵn đơn khớp ngày bay (`goiYDon`), sale đổi được; khách có đơn thì bắt buộc chọn, lệch ngày thì cảnh báo. Khách chưa có đơn, hoặc đơn không đặt trong app (nguồn khác `APP`), chỉ nhận trong chat.
- Bấm Gửi thì khách nhận trong chat, trong đơn tour ở app (`tickets` của `GET /app/bookings/:id`) và thông báo mở thẳng đơn đó. App chỉ hiện bản đã gửi: sửa mà chưa gửi lại thì khách vẫn thấy bản cũ. Tin gửi lại ghi "CẬP NHẬT". Digital không dùng được.
- Hãng không có API công khai để tra vé bằng mã đặt chỗ. **Không tự tạo mã QR lên máy bay**: chỉ hãng cấp sau khi làm thủ tục.
- Mã đặt chỗ kèm họ tên là mở được vé trên trang hãng: không ghi vào nhật ký thao tác, không đưa vào lời nhắc AI (`cheVe` ở `common/ve-may-bay.ts`).

## Số điện thoại và chốt tour (chốt ngày 2026-11-12)
- **Chốt tour bắt buộc khách có số điện thoại** (backend trả `NEED_PHONE`). Khách Zalo không tự có số: sale xin khách rồi nhập ở menu ⋯ → "Cập nhật số điện thoại khách". Chốt khi chưa có số thì hộp hỏi số trước. Số đã thuộc khách khác thì từ chối, không tự gộp. Nhập sẽ ghi log nội bộ. Chưa làm nút xin số qua Zalo.

## Tài khoản app Mobile (chốt ngày 2026-11-16)
- API app nằm trong backend này ở `/api/v1/app/...`, chi tiết và tiến độ ở `docs/app-mobile-api.md`. Không chuyển dữ liệu từ backend e-commerce cũ.
- **Không có đăng ký trong app.** Sale tạo ở menu ⋯ → "Tài khoản app của khách", chỉ khi khách có SĐT và có đơn đã chốt. Tên đăng nhập = SĐT, mật khẩu ngẫu nhiên 6 ký tự (hoa, thường, số) chỉ hiện cho sale một lần, không lưu dạng đọc được, không ghi vào log. Cấp lại mật khẩu đăng xuất máy đang dùng.
- Tài khoản nối với khách chat theo `app_accounts.customerId`. Khách đổi họ tên trong app thì đổi `customers.name`, tên cũ vào `aliases`.
- **Đặt tour trong app** (chốt 2026-11-16): đơn `deals` nguồn `APP`, hội thoại kênh APP lên đầu hộp thư ở Chờ xử lý, chia sale. Trạng thái khách thấy (`deals.bookingStatus`): Chờ xác nhận → Đã xác nhận (sale chốt) → Đã cọc (cọc 50%, sale bấm) → Đã thanh toán → Đang đi tour, Hoàn thành (máy tự đổi theo ngày, cả đơn chưa cọc); Đã huỷ; Đã hoàn tiền (thôi tính doanh thu). Giá trẻ em 80%, em bé 40%, giá lấy từ website.
- **Đợt 3** (2026-11-16): thông báo trong app khi đơn đổi trạng thái (chưa có thông báo đẩy), tour yêu thích, góp ý (ghi log nội bộ vào hội thoại app), ảnh đại diện. **Bỏ thân nhân.**
- **Điểm thưởng** chỉ xét bậc, không trừ tiền: 1.000 đ = 1 điểm, cộng một lần khi Hoàn thành. 6 bậc Đồng 0, Bạc 10.000, Vàng 50.000, Bạch Kim 100.000, Kim Cương 200.000, Ruby 500.000. Bỏ mã giới thiệu. Thông báo đẩy để sau.
- **Nội dung tab Tài khoản của app** (2026-12-30): chỉ admin toàn quyền sửa ở trang Quản trị Mobile (chung với danh mục, banner, logo), có nháp và xuất bản riêng từng khu vực. Mục Liên hệ của Điều khoản và Bảo mật tự lấy từ thông tin doanh nghiệp. Đổi cấu trúc thì sửa cả `common/mobile-content.ts`, `components/mobile/noi-dung.ts` và `constants/mobileContent.ts` của app.

## Xoá hội thoại, xoá tin, tab Khôi phục (chốt 2026-11-12, đổi 2026-11-26)
- **Xoá mềm** (chủ dự án yêu cầu 2026-11-26): xoá hội thoại / tin chỉ đặt `isAvailable = false`. Chỉ `ADMIN` toàn quyền vào tab **Khôi phục** (cùng mục "Nhật ký & Khôi phục" ở `/activity?tab=trash`) thấy lại, khôi phục, hoặc **xoá hẳn** khỏi database. Xoá hẳn hội thoại: tin nhắn, đơn, nhãn tour, file đính kèm; khách không còn hội thoại nào thì xoá luôn khách; có đơn đã chốt thì xác nhận thêm vì doanh thu giảm.
- Xoá hội thoại: chỉ `ADMIN` toàn quyền (menu ⋯ khung chat). Khách nhắn tin mới thì hội thoại tự hiện lại với tin mới.
- Xoá tin: **ai cũng xoá được mọi tin** (sale, admin, admin phòng trong phạm vi; Digital chỉ xem), menu "⋯" cạnh tin. Không xoá dòng nhật ký nội bộ. Khách web/app thấy "Tin nhắn đã được thu hồi"; **Zalo OA không có API thu hồi tin** (đã tra danh sách tài liệu Zalo 2026-11-26), Facebook cũng không, nên khách 2 kênh này vẫn thấy tin, giao diện báo trước.
- Sửa tin: chỉ người gửi, chỉ tin nhân viên có chữ, chỉ kênh WEB/APP (khách thấy bản sửa kèm "Đã chỉnh sửa"). Zalo/Facebook không cho sửa nên ẩn nút.
- **Biểu cảm** (2026-11-26): nút mặt cười cạnh tin (tin khách: bên phải bong bóng; tin mình: bên trái), rê chuột hiện 6 biểu cảm (thích, tim, haha, wow, buồn, phẫn nộ); mỗi nhân viên một biểu cảm mỗi tin, bấm lại để gỡ. Khách web/app thấy biểu cảm nhân viên thả. Zalo: gửi `sender_action.react_icon` qua `/v3.0/oa/message/cs` (theo diễn đàn Zalo, chưa chạy thật; lỗi thì vẫn lưu và báo sale). Khách Zalo thả 6 loại này thì hiện dưới tin thay cho dòng nhật ký.
- **Nhật ký thao tác** (2026-11-26, `/activity`, chỉ `ADMIN` toàn quyền): mọi thao tác ghi thành công của nhân viên (nhắn gì, sửa/xoá tin, chốt tour, tạo tài khoản, voucher, cài đặt, đăng nhập, khôi phục...) ghi tự động bằng `ActivityInterceptor`; mô tả từng route ở `common/activity.ts`. Xem theo **từng ngày** (giờ VN), lọc theo người, nhóm, tìm chữ. Không ghi mật khẩu/token/khoá bí mật. Route ghi mới chưa có mô tả vẫn được ghi là "Thao tác khác".
- Đây là ngoại lệ của quy tắc "Lưu vĩnh viễn" bên dưới, chỉ do admin chủ động.

## Gửi quảng cáo đồng loạt (chốt 2026-11-30)
- Trang `/broadcast`, **mọi vai trò nhắn tin** (sale, admin, admin phòng trong phạm vi) gửi được; Digital không. Chọn khách bằng ô tick, tối đa 500 khách, chữ tối đa 1.000 ký tự, kèm 1 ảnh.
- Zalo gửi dạng **tin truyền thông** (Zalo cấm quảng cáo trong tin tư vấn): dòng đầu là tiêu đề. Facebook chỉ gửi được trong 24 giờ từ tin cuối của khách, khách quá hạn thì từ chối cả lần gửi. Web/App là tin nhân viên `Tên · Quảng cáo`.
- **Đổi 2026-12-08:** trang chỉ còn gửi **bài viết Zalo** đã đăng: tab Bài viết Zalo / Tạm thời (bài chưa có link, chỉ xem) / Lịch sử gửi; thẻ bài bình thường, nút "Gửi đồng loạt" mới hiện ô tick; xem bài trước rồi kéo xuống gửi cho nhiều khách; lời chào có `{tên khách}`, sửa tên gọi ở bước xem lại; **gửi sau 10 giây** (đếm lùi góc dưới phải, bấm X thu hồi). Trong hội thoại: menu ⋯ → "Tìm bài viết Zalo" tick nhiều bài gửi cho khách đó. **Soạn bài viết Zalo (2026-12-09):** nút "Soạn bài viết" tạo bài chữ + ảnh (link https) qua API Zalo, **luôn ở trạng thái ẩn**; chỉ ADMIN và admin phòng được cho hiện bài. Thẻ tương tác (bộ sưu tập, biểu mẫu, hộp quà) chưa có API, thêm trên web OA. Làm lại giống trang soạn bài Zalo OA (2026-12-09): ảnh tải lên lưu trên VPS, công khai để Zalo đọc được; nội dung có định dạng; nút thao tác thành dòng link cuối bài; "Xuất bản" chỉ ADMIN và admin phòng; chưa có đặt lịch. Bảng số liệu có nút Thao tác (Xem, Sửa, Xoá); Sửa và Xoá chỉ ADMIN và admin phòng, sửa giữ nguyên trạng thái hiện/ẩn, bài có video / thẻ sản phẩm / biểu mẫu / hộp quà thì sửa trên web OA; dạng Thẻ không có nút Xoá. Các dòng dưới về Soạn / Mẫu là quy tắc cũ (2026-11-30), giao diện đã bỏ.
- Trang 3 tab (chủ dự án chốt 2026-11-30): Soạn (nội dung + xem trước cùng màn hình, chọn khách bên dưới, mặc định không chọn ai; không chọn khách thì nút là **Lưu mẫu**), Mẫu đã lưu, Lịch sử. Mẫu **dùng chung cả công ty**; gửi xong **luôn tự lưu** nội dung thành mẫu. Người tạo, admin toàn quyền, admin phòng xoá được mẫu.
- **Khách quan tâm** một lần gửi (2026-11-30): khách nhắn lại trong `NGAY_QUAN_TAM` = 3 ngày sau khi nhận (Zalo/Facebook không báo đã đọc / bấm). Hiện ở tab Lịch sử (số khách, % trên tin gửi thành công) và chi tiết từng khách (lần nhắn đầu + câu khách nói).
- Danh sách chọn khách **tải dần 30 người mỗi lần** (2026-12-01, `GET /broadcasts/recipients?skip&take`, trả `items/total/sendable/hasMore`), kéo tới cuối thì tải tiếp. "Chọn tất cả" chọn mọi khách gửi được theo bộ lọc kể cả chưa tải tới (`sendable=1`, tối đa 500).
- Gửi không đổi người phụ trách, chế độ bot, không đẩy hội thoại lên đầu hộp thư. Mỗi tin vẫn ghi vào hội thoại; khách lỗi ghi lý do riêng.

## Lịch hẹn nhắc (chốt 2026-12-01)
- Chỉ đặt hẹn trong hội thoại của từng khách (cột thông tin khách → "Hẹn nhắc lại"). Trang Lịch hẹn nhắc chỉ xem (theo Tuần hoặc Tháng, có mũi tên sang kỳ khác), dời, xong hẹn; không còn nút "Thêm lịch hẹn".

## Trang Đơn đặt tour (chốt 2026-12-01)
- Mỗi cột Chờ xác nhận / Đã chốt / Đã huỷ hiện **5 đơn mới nhất**, nút "Phóng to" xem toàn bộ đơn của cột. "Mở hội thoại" mở **tab mới**.

## Chat nội bộ (chốt 2026-12-08)
- Tab **Nội bộ** trong trang Hội thoại, mọi vai trò nhắn tin dùng được (Digital không). Không có nút Nhắn mới: tìm người chưa từng nhắn bằng **đúng Gmail** (gõ thiếu không ra), bấm vào là nhắn thẳng, không cần chấp nhận.
- Nhóm chỉ tạo từ chat 1-1, tối thiểu 3 người; tên không bắt buộc, trống thì là tên gọi (không kèm họ) các thành viên. Chủ nhóm toàn quyền; Phó nhóm như Chủ nhóm trừ giải tán, chọn Phó, chuyển chủ nhóm, xoá Phó. Chỉ ghim **tin**, không ghim hội thoại. Tắt thông báo vẫn báo khi bị @ hoặc @Tất cả.
- Nội dung chat nội bộ không ghi vào nhật ký thao tác và không bao giờ ra phía khách. Quy tắc ở `common/noi-bo.ts`.

## Chia việc
Không có phân công tay. Khi khách đòi gặp nhân viên: khách cũ về người phụ trách cũ nếu đang trực; không thì người đang giữ ít khách nhất (`CONTACT` + `PENDING`), hoà thì người lâu chưa được chia. Sau `CONTACT_ACCEPT_MINUTES` chưa ai trả lời khách (bot vẫn chạy) thì tự chuyển người khác. Khách có đơn chờ xác nhận mà chưa ai phụ trách cũng được chia. Sale tắt "Đang trực" thì không nhận khách mới. Admin toàn quyền bật/tắt **Chia việc tự động** ở trang Cài đặt (2026-12-11, bảng `app_settings`): tắt thì không tự chuyển người sau N phút và không tự chia khách chưa có người, dùng khi chưa có nhân viên trực để không bị lặp dòng "Quá N phút...". Chưa đặt thì theo `TU_DONG_CHIA_LAI` trong `.env`.

## Ai được nhắn (`common/locks.ts`, đổi ngày 2026-11-06)
Không còn khoá khung nhắn và các nút Tiếp quản, Nhận xử lý, Xử lý hộ, Lấy lại. Sale nào cũng nhắn được:

| Tình huống | Gửi tin thì |
|---|---|
| Chưa ai phụ trách | Người gửi nhận khách, bot dừng ("trả lời là nhận") |
| Đã chia cho người khác nhưng người đó chưa trả lời | Người trả lời trước nhận khách |
| Người khác đang phụ trách và đã trả lời | Tin ghi "Thảo (hỗ trợ Minh)", Minh vẫn phụ trách và được báo |
| Đồng nghiệp đang soạn (15 giây) hoặc vừa gửi (`COLLISION_WARN_SECONDS`) | Hỏi lại "Minh đang nhắn, vẫn gửi?", không chặn |

Mọi người thấy "Minh đang soạn tin" theo thời gian thực. Chuyển khách bằng nút "Chuyển cho đồng nghiệp", kèm ghi chú nội bộ; ai cũng chuyển được, log ghi ai chuyển. Chỉ người phụ trách trả lại cho bot được.

Log nội bộ chỉ admin (sale) thấy, khách không thấy. Tin nhân viên gửi làm bot và trả lời tự động dừng.

## Thông tin khách
- **App:** đã đăng nhập, lấy tên và SĐT từ tài khoản, không hỏi lại.
- **Web:** không đăng nhập, bot chào và **xin tên + SĐT trước rồi mới giải đáp**. Không cho thì nhắc: "cần họ tên và số điện thoại để thuận tiện cho việc tư vấn và liên hệ".
- **Cùng SĐT, tên gần giống** (Hoa, Nguyễn Hoa, Thị Hoa, Nguyễn Thị Hoa): nối tiếp, admin thấy một hội thoại duy nhất, lưu các cách viết vào `aliases`.
- **Cùng SĐT, tên khác hẳn:** yêu cầu nhập lại. Đây là đề xuất chờ chủ dự án xác nhận.
- **Máy khác** nhập trùng số: `loadHistory = false`, phía khách **không** tải tin cũ. Admin vẫn nối tiếp.
- SĐT web chưa có OTP nên hiện "Chưa xác minh".

## Lưu trữ
Tin nhắn trong database này **lưu vĩnh viễn**. Việc xoá sau 3 ngày chỉ là phía khách cho nhẹ.

## Trả lời tự động
Thứ tự: đòi gặp nhân viên, quy tắc tự động, rồi mới đến bot. Quy tắc gồm tin đầu tiên, theo từ khoá, ngoài giờ (không lặp trong 12 giờ). Dừng khi nhân viên đang xử lý hoặc đã tắt riêng cho khách đó.

## Thống kê
Khách, số điện thoại để lại, Liên hệ, đơn chốt, doanh thu theo kênh / tour / người chốt, 10 khách chi nhiều nhất, thời gian trả lời khách đòi gặp nhân viên (trung vị, tỷ lệ trong 5 phút, trung bình theo từng sale), chi phí Gemini quy ra tiền Việt. Kỳ (đổi 2026-11-17, trang mới theo Stitch, API `/stats/board`): 7 ngày và 30 ngày hiện theo ngày, quý = 13 tuần hiện theo tuần; doanh thu so với kỳ liền trước cùng độ dài. 5 mảng: Khách & Quan tâm, Tour, Hiệu suất sale, Doanh thu đã chốt, Kênh & Chi phí AI (Nhu cầu tour Digital giữ nguyên). Khách nhắn theo ngày tính theo ngày nhắn gần nhất (`lastCustomerMessageAt`); bản đồ giờ cao điểm dùng lúc khách đòi gặp nhân viên, không quét bảng `messages`. Doanh thu và khách chi nhiều nhất chỉ cộng đơn Đã chốt (`CONFIRMED`, không `voidedAt`); đơn chờ xác nhận hiện riêng. Làm mới 5 phút, không cần thời gian thực. Google không có API trả số tiền theo key, nên chi phí = token ghi nhận × giá cấu hình, là số ước tính.
