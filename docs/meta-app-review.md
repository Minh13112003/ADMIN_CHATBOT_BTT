# Nộp xét duyệt Meta: nhắn tin và bình luận

| Quyền | Loại | Video |
|---|---|---|
| `pages_show_list` | Đang có | 1 |
| `pages_manage_metadata` | Đang có | 1 |
| `pages_messaging` | Đang có | 1 |
| Business Asset User Profile Access | Đang có trong danh sách | 1 |
| `pages_read_engagement` | Đang có | 2 |
| `pages_read_user_content` | **Xin mới** | 2 |
| `pages_manage_engagement` | **Xin mới** | 2 |
| `read_insights` | **Xin mới** (thêm 2026-12-28) | 3 |

Không nộp Human Agent và `pages_manage_posts` (đăng bài, để sau: `docs/meta-app-review-dang-bai.md`). Có trong danh sách thì gỡ ra.

---

# Phần A. Chuẩn bị (chưa quay)

## A1. Đưa code mới lên VPS
Xong thì menu bên trái trang quản trị có mục **Trang Facebook**.

## A2. Thêm 3 quyền mới vào ứng dụng
developers.facebook.com → Ứng dụng của tôi → chọn ứng dụng → **Trường hợp sử dụng** (Use cases) → mục quản lý Trang → **Thêm** `pages_read_user_content`, `pages_manage_engagement` và `read_insights`.

## A3. Tạo lại Page token có đủ quyền

**Cẩn thận:** token này thay token đang dùng để nhắn tin. Dán sai hoặc dán token ngắn hạn thì tin Messenger sẽ ngừng về.

1. Vào developers.facebook.com/tools/explorer
2. Ô **Meta App**: chọn đúng ứng dụng.
3. Ô **User or Page**: chọn **Get User Access Token**.
4. Ô **Permissions**, thêm đủ 7 quyền: `pages_show_list`, `pages_manage_metadata`, `pages_messaging`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`, `read_insights`.
5. Bấm **Generate Access Token** → chọn đúng Trang công ty → đồng ý.
6. Chép token → mở developers.facebook.com/tools/debug/accesstoken → dán → **Debug** → cuối trang bấm **Extend Access Token** → chép token dài.
7. Quay lại Explorer, dán token dài vào ô Access Token, ô địa chỉ gõ `me/accounts?fields=name,id,access_token` → **Submit** → chép `access_token` cạnh tên Trang công ty.
8. Dán token đó vào Debugger: phải thấy **Type = Page**, **Expires = Never**, đủ 7 quyền. Đúng cả 3 mới làm tiếp.

Không gửi token cho ai, kể cả trong khung chat.

## A4. Dán token vào trang quản trị
**Kênh kết nối** → **Facebook Messenger** → **Quản lý thông tin kết nối** → **Page access token** bấm **Thay đổi** → dán → **Lưu thông tin**. Phải hiện **Kết nối thành công**, và dòng **Quyền xem bài viết, bình luận và số liệu Trang** có dấu ✓. Dấu ✕ thì dòng đó ghi rõ còn thiếu quyền nào (nhắn tin vẫn chạy).

## A5. Thử trước
- Nhắn Trang từ tài khoản thử: tin vào trang quản trị, trả lời tới được.
- Tài khoản thử bình luận một bài; mở **Trang Facebook** → **Bình luận**: thấy bình luận đó.
- Vẫn ở **Trang Facebook**, đăng nhập admin: khung **Số liệu Trang** ra số, bấm **Số liệu** ở một bài ra số. Trang dưới 100 lượt thích thì Facebook không trả số.

Lỗi thì chụp màn hình gửi lại, đừng quay vội.

## A6. Tài khoản thử
- Một tài khoản Facebook thử đã được thêm vai trò **Người kiểm thử** trong ứng dụng (đóng vai khách).
- Một tài khoản đăng nhập trang quản trị cho người duyệt, quyền **admin phòng** (để thấy nút Xoá bình luận và số liệu; tài khoản sale không thấy).

## A7. Máy quay
- **Clipchamp** (có sẵn trên Windows 11) → **Ghi màn hình**.
- Cửa sổ trình duyệt riêng, chỉ 2 thẻ: trang quản trị và Facebook. Toàn màn hình, tắt thông báo.
- Tài khoản thử đăng nhập ở cửa sổ ẩn danh hoặc điện thoại.
- Quay xong, bấm **Văn bản** để chèn phụ đề tiếng Anh, xuất 1080p.
- Rê chuột chậm, sau mỗi cú bấm dừng 2 giây.

---

# Phần B. Đoạn mở đầu: cấp quyền (quay 1 lần, ghép vào đầu cả 3 video)

| # | Làm gì | Phải thấy | Phụ đề (chép dán) |
|---|---|---|---|
| 1 | Đăng nhập trang quản trị | Trang **Hội thoại** | `This is our internal tool. Only our employees log in.` |
| 2 | Mở Graph API Explorer, chọn ứng dụng, **Get User Access Token** | Danh sách quyền | `Our administrator grants permissions to our app.` |
| 3 | **Generate Access Token** | Hộp đồng ý của Facebook | `The administrator signs in with Facebook.` |
| 4 | Nếu hộp chỉ hỏi "Tiếp tục", bấm **Chỉnh sửa quyền truy cập**. Chọn Trang công ty, dừng 3 giây ở danh sách quyền, đồng ý | Tên Trang và các quyền | `The administrator selects our company Page and grants access.` |

- **Dừng quay ngay sau bước 4**, vì token sẽ hiện trên màn hình.
- Giữ nguyên mọi quyền và mọi Trang đang chọn. Không chép hay dán token nào.
- Không gỡ ứng dụng trong cài đặt Facebook để làm hộp đồng ý hiện lại: gỡ là token đang dùng bị huỷ.

---

# Video 1. Kết nối và nhắn tin

## Câu mô tả (dán vào từng quyền)

**pages_show_list**
```
We use pages_show_list so that our administrator can select our company Page when granting access to our app. It is also required by the other Page permissions we request. We only work with our own company Page.
```

**pages_manage_metadata**
```
We use pages_manage_metadata to subscribe our Page to webhooks, so that messages customers send to our Page arrive in our team inbox in real time and our staff can answer them.
```

**pages_messaging**
```
We use pages_messaging to receive messages sent to our Page and to let our employees reply from one shared inbox together with our other channels. An employee can also send one private reply to a person who commented on our Page post, to answer questions such as tour prices.
```

**Business Asset User Profile Access**
```
We use Business Asset User Profile Access to show the name and profile picture of customers who message our Page, so employees can recognise who they are talking to and address them by name. This information is shown only to our employees inside the app and is not shared with third parties.
```

## Kịch bản

| # | Làm gì | Phải thấy | Phụ đề |
|---|---|---|---|
| 1 | Menu → **Kênh kết nối** | Thẻ Facebook "Đã kết nối", tên Trang | `The app is connected to our company Page.` |
| 2 | **Quản lý thông tin kết nối** → **Kiểm tra kết nối** | "Kết nối thành công" kèm từng bước | `The app subscribes our Page to webhooks.` |
| 3 | Tài khoản thử mở Messenger, nhắn Trang: `Hello, how much is the Da Nang tour?` | Tin đã gửi | `A customer sends a message to our Page.` |
| 4 | Về trang quản trị → **Hội thoại**, tìm tên tài khoản thử | Hội thoại mới có tên, ảnh đại diện | `The message arrives in our inbox with the customer's name and profile picture.` |
| 5 | Mở hội thoại, gõ `Hello, this is BenThanh Tourist. Which departure date do you prefer?` → gửi | Tin hiện bên phải | `An employee replies manually.` |
| 6 | Sang Messenger tài khoản thử | Nhận được câu trả lời | `The customer receives the reply in Messenger.` |

Dùng ô tìm để không lộ tên và tin của khách thật.

---

# Video 2. Bài viết và bình luận

## Câu mô tả (dán vào từng quyền)

**pages_read_engagement**
```
We use pages_read_engagement to read the posts published on our own Page, including their text, picture and number of comments, and show them to our employees inside our app. Employees need to see which post a customer is commenting on before they answer.
```

**pages_read_user_content**
```
We use pages_read_user_content to read the comments that people leave on our own Page posts and show them to our employees, so that questions about tours, prices and departure dates are answered quickly from the same app they use for customer messages.
```

**pages_manage_engagement**
```
We use pages_manage_engagement to let our employees reply to comments on our Page posts, hide spam comments, and delete abusive comments. Every action is started manually by an employee; nothing is automated.
```

## Kịch bản

Dùng **bài có sẵn** trên Trang.

| # | Làm gì | Phải thấy | Phụ đề |
|---|---|---|---|
| 1 | Tài khoản thử vào Trang, bình luận 2 câu trên một bài: `How much is this tour?` và `Spam test comment` | 2 bình luận trên Facebook | `A visitor comments on our Page post.` |
| 2 | Trang quản trị → **Trang Facebook** → **Làm mới** | Danh sách bài và số bình luận | `The app reads the posts of our own Page.` |
| 3 | Bấm **Bình luận** đúng bài đó | 2 bình luận, có tên người viết | `Employees see the comments on our posts.` |
| 4 | Câu hỏi giá: **Trả lời** → gõ `Hello, we will send you the price now.` → **Gửi** | Câu trả lời của Trang hiện bên dưới | `An employee replies to the comment.` |
| 5 | Sang Facebook, tải lại | Câu trả lời đã có | `The reply appears on Facebook.` |
| 6 | Cũng câu đó: **Nhắn riêng** → gõ `Here is the tour price information.` → **Gửi** | "Đã nhắn riêng" | `The employee sends one private reply to the commenter.` |
| 7 | Mở Messenger tài khoản thử | Nhận tin riêng | `The commenter receives it in Messenger.` |
| 8 | Câu spam: **Ẩn** | "Đang ẩn" | `The employee hides a spam comment.` |
| 9 | **Hiện lại** | Hết "Đang ẩn" | `The comment can be shown again.` |
| 10 | **Xoá** → **Bấm lần nữa để xoá** | Bình luận biến mất | `The employee deletes an abusive comment.` |
| 11 | Sang Facebook, tải lại | Bình luận không còn | `It is removed from Facebook.` |

---

# Video 3. Số liệu Trang

## Câu mô tả (dán vào quyền)

**read_insights**
```
We use read_insights to show our managers the performance of our own Page and its posts inside our app: followers, views, viewers, engagements, Page visits, and clicks and reactions for each post. Managers use these numbers to see which tour posts interest customers. The data is read-only, shown only to our managers, and is not shared with third parties.
```

## Kịch bản

Đăng nhập bằng tài khoản **admin phòng** hoặc admin.

| # | Làm gì | Phải thấy | Phụ đề |
|---|---|---|---|
| 1 | Menu → **Trang Facebook** | Khung **Số liệu Trang** có số | `Managers see the insights of our own Page.` |
| 2 | Bấm **7 ngày**, rồi **28 ngày** | Số đổi theo kỳ | `They can view the last 7 or 28 days.` |
| 3 | Bấm **Số liệu** ở một bài | Lượt xem, người xem, lượt bấm, cảm xúc | `They can see the insights of each post.` |

---

# Phần C. Ô hướng dẫn kiểm thử (dán một lần)

```
This is an internal customer-service web app of BenThanh Tourist, a travel company. It is used only by our own employees to manage our own Facebook Page. Customers never log in to this app. An administrator grants access once through Facebook and saves the Page access token on the "Kênh kết nối" (Channel connections) screen. The interface is in Vietnamese; the screencasts have English captions.

Test URL: [địa chỉ trang quản trị]
Test account: [email thử] / [mật khẩu thử]
Facebook Page: [tên Trang]

How to test:
1. Log in with the test account.
2. Send a message to our Page from a test Facebook account. Open "Hội thoại" (Inbox), open the conversation and reply.
3. Comment on a post of our Page. Open "Trang Facebook" (Facebook Page) and click "Làm mới" (Refresh).
4. Click "Bình luận" (Comments) on that post. You can reply ("Trả lời"), send a private reply ("Nhắn riêng"), hide ("Ẩn") or delete ("Xoá") the comment.
5. At the top of the same screen, "Số liệu Trang" shows the Page insights for 7 or 28 days. Click "Số liệu" (Insights) on a post to see that post's insights.
```

## Trước khi bấm Gửi
- [ ] Mỗi quyền đã có câu mô tả và đính kèm đúng video.
- [ ] Video không lộ token, App Secret, mật khẩu, khách thật.
- [ ] Đăng nhập thử bằng tài khoản người duyệt ở cửa sổ ẩn danh được.
- [ ] Đã xoá bình luận thử.
- [ ] Giữ tài khoản người duyệt tới khi có kết quả.
