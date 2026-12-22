# API khách hàng có số điện thoại

## Nhận diện số điện thoại
Tin mới từ khách qua WEB, APP, ZALO, FACEBOOK được kiểm tra tự động; nhận số di động Việt Nam dạng 0xxxxxxxxx hoặc +84 và số quốc tế có dấu +, ví dụ +33 612383079. Có thể viết liền hoặc có dấu cách/chấm/gạch; số quốc tế được chuẩn hóa bằng libphonenumber-js thành +mã quốc gia và số quốc gia. Chỉ điền khi hồ sơ chưa có số và không trùng khách khác. Số do khách gửi trong chat được đánh dấu chưa xác minh. Không tự gộp hồ sơ. Admin có nút quét tin nhắn cũ theo lô, chạy khi cần.

## Cấp quyền cho website đối tác

1. Triển khai backend/frontend, thay phần map IP cũ trong cấu hình nginx đang chạy bằng phần geo/map tin cậy Cloudflare trong deploy/nginx-vinhsang-chat.conf, kiểm tra cấu hình và reload nginx. Backend không được công khai cổng 4000. Dùng HTTPS và IP nguồn thực của máy chủ; không tin header chuyển tiếp từ máy khách trực tiếp.
2. Vào Quản trị → API khách hàng với tài khoản ADMIN.
3. Nhập tên hệ thống và IP công cộng cố định của backend đối tác (tối đa 10). Không cần biết tên miền. Chọn thời hạn khóa (1–365 ngày, mặc định 90 ngày). Cấp khóa API, sao chép một lần và chuyển qua kênh bảo mật cho người quản lý backend đối tác.
4. Đối tác đặt khóa vào secret của backend, tuyệt đối không đặt khóa trong JavaScript trình duyệt hoặc URL. Mỗi API chỉ cho phép IP đã khai báo cùng khóa hợp lệ.
5. Khi thay IP hoặc nghi ngờ lộ khóa, cấp khóa mới (khóa cũ hết hiệu lực) hoặc thu hồi ngay.

## API

GET /api/v1/external/customers?limit=100

Header: Authorization: Bearer <API_KEY>

Ví dụ (khóa mẫu, không dùng thật):

```bash
curl 'https://chatadmin.benthanhtourist.com/api/v1/external/customers?limit=100' \
  -H 'Authorization: Bearer <API_KEY>'
```

Kết quả minh họa:

```json
{
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000001",
      "name": "Khách mẫu",
      "phone": "0900000001",
      "phoneVerified": false,
      "updatedAt": "2026-12-22T08:00:00.000Z",
      "channels": ["ZALO"]
    }
  ],
  "nextCursor": null
}
```

Nếu nextCursor khác null, gọi GET /api/v1/external/customers?limit=100&cursor=<nextCursor> cho đến khi hết. Chỉ trả khách có số, không trả nội dung chat, mã định danh bên Zalo/Facebook, tài khoản hoặc giấy tờ. Không hỗ trợ ghi dữ liệu. Mỗi lần tối đa 100 khách; giới hạn 30 yêu cầu/phút/IP. HTTP 401 khi khóa hoặc IP không hợp lệ, 429 khi vượt giới hạn. Phản hồi không lưu cache; production yêu cầu HTTPS, có header nosniff và no-referrer. Khóa hết hạn, đã thu hồi hoặc IP sai đều bị từ chối. Nhật ký truy cập chỉ ghi kết quả/số bản ghi, không ghi khóa hoặc dữ liệu khách. Khóa ngẫu nhiên 256 bit, lưu SHA-256 trong app_settings; không migration. Tích hợp chưa được kiểm tra trên VPS thật. Khi deploy bản mới, tin khách đến sau đó được kiểm tra tự động; tin nhắn đã lưu dùng nút Quét tin nhắn cũ, không cần nhập lại lịch sử từ kênh. Git push chỉ cập nhật GitHub; cập nhật VPS theo hướng dẫn deploy/HUONG-DAN-DEPLOY.md và áp dụng cấu hình nginx đã sửa.

## Các kiểm soát theo OWASP API Security Top 10

- API2 / API5: khóa riêng ngẫu nhiên, băm SHA-256, hết hạn, so sánh constant-time, IP allowlist, chỉ ADMIN quản lý khóa; production bắt buộc HTTPS.
- API3: chỉ chọn trường dữ liệu cần thiết, không trả tin nhắn, mật khẩu hoặc ID người dùng ngoài.
- API4 / API6: giới hạn 30 yêu cầu/phút/IP, 100 khách/trang; phân trang bằng cursor, quét tin cũ theo lô.
- API8 / API9: header chống lưu cache, no-referrer, nosniff; chỉ tin header IP từ proxy Cloudflare đã xác thực, tài liệu hóa endpoint và cách thu hồi.
- Kiểm thử tự động cho khóa sai/hết hạn/thu hồi, IP sai, kết nối HTTP production, dữ liệu trả về và phân trang. Cần kiểm tra cấu hình máy chủ thật trước khi cấp quyền.

Tham khảo OWASP API Security Top 10: https://owasp.org/API-Security/editions/2023/en/0x11-t10/

Tham khảo bảo mật: https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html và https://www.cloudflare.com/ips/
