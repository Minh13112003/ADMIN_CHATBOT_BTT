# Dữ liệu

Nguồn chuẩn: `backend/prisma/schema.prisma`.

| Bảng | Vai trò |
|---|---|
| `users` | Tài khoản `ADMIN`, `DEPT_ADMIN`, `DIGITAL`, `SALE`; phòng ban, phạm vi Digital (`scopeIds`), mã nhân viên, vị trí, đang trực, `avatarPath` ảnh đại diện tự tải ở trang cá nhân |
| `departments` | Phòng ban (FIT, Inbound...). Hội thoại thuộc phòng của người phụ trách |
| `customers` | Khách, SĐT duy nhất, các cách viết tên trong `aliases` |
| `customer_identities` | Mã khách theo từng kênh: `(channel, externalId)` trỏ về một khách |
| `conversations` | Mỗi khách một hội thoại liên tục trên mỗi kênh: trạng thái, chế độ bot/nhân viên, người phụ trách, hoạt động gần nhất, hẹn nhắc (`followUpAt`), lần cuối khách xem tin (`customerSeenAt`). `helperId` không dùng nữa |
| `messages` | Tin nhắn lưu vĩnh viễn. `senderType`: khách, bot, tự động, nhân viên, hệ thống. `internal = true` là log không gửi cho khách. Tin có file: `attachmentPath` (đường dẫn trong bucket Supabase Storage, không phải link), `attachmentType`, `attachmentName`, `attachmentSize`; `text` có thể rỗng |
| `quick_templates` | Mẫu trả lời nhanh |
| `auto_reply_rules` | Quy tắc tự động: tin đầu, từ khoá, ngoài giờ |
| `deals` | Đơn đặt tour. `status`: chờ xác nhận / đã chốt / huỷ, chỉ `CONFIRMED` không `voidedAt` tính doanh thu. `source`: khách tự đặt qua chatbot hay sale nhập. `tourCode` mã đợt khởi hành, `orderCode` id booking BE Mobile, `bookingStatus` trạng thái BE Mobile báo về; `bookingUpdatedAt` là mốc `occurredAt` mới nhất đã áp dụng để bỏ cập nhật cũ. Từ 11/11/2026 sale chốt thì backend tự ghi `tourKey`, `departureDate`, `unitPrice` (giá/người theo ngày khởi hành), `subtotal`, `voucherId`/`voucherCode`, `discount`, và `amount = subtotal - discount`; đơn cũ để trống các cột này |
| `tour_interest_tags` | Sale gắn "tour quan tâm" cho hội thoại, mỗi dòng ghim một tin (`messageId`). Cùng tour gắn lại là dòng mới (lần 2, lần 3). Tên tour và địa điểm lấy từ danh mục website lúc gắn |
| `vouchers` | Voucher của admin phòng ban hoặc admin toàn quyền: giảm số tiền hoặc phần trăm có trần, phạm vi một tour / một địa điểm / mọi tour, ngày hiệu lực, số lần tối đa, tạm khoá. `tier`: chỉ khách app đúng hạng đó; `maxUsesPerCustomerMonth`: lượt mỗi khách mỗi tháng (2026-11-16). Số lần đã dùng đếm từ đơn đã chốt còn tính, không lưu bộ đếm |
| `contact_responses` | Mỗi lần khách đòi gặp nhân viên được trả lời: bao nhiêu giây, ai trả lời. Nguồn số "thời gian phản hồi" |
| `ai_usage` | Token Gemini từng lần gọi, nguồn chi phí |
| `place_interests` | Địa điểm máy nhận ra trong tin khách, mỗi khách mỗi địa điểm tối đa 1 dòng mỗi ngày (giờ Việt Nam) |
| `deal_guests` | Hành khách của đơn đặt từ app (khách 1 = người đặt), họ tên, ngày sinh, CCCD, hộ chiếu để làm thủ tục |
| `app_accounts` | Tài khoản đăng nhập app Mobile, một khách tối đa một tài khoản (`customerId` duy nhất). Đăng nhập bằng `phone`; mật khẩu, PIN, refresh token chỉ lưu bản băm. Thông tin làm thủ tục (ngày sinh, CCCD, hộ chiếu), `earnedPoints` xét hạng, `avatarPath` ảnh đại diện |
| `app_notifications` | Thông báo trong app (tab chuông), tạo khi đơn app đổi trạng thái, `refType = BOOKING` + `refId` id đơn |
| `app_favorites` | Tour yêu thích của tài khoản app, giữ tên, ảnh, giá lúc thêm. Một tour một dòng mỗi tài khoản |
| `app_feedbacks` | Góp ý khách gửi trong app |
| `message_reactions` | Biểu cảm thả vào tin (2026-11-26): `like`, `heart`, `haha`, `wow`, `sad`, `angry`. Mỗi người một biểu cảm mỗi tin, khoá `(messageId, actorKey)`: `actorKey` = id nhân viên, hoặc `customer` khi khách Zalo thả |
| `activity_logs` | Nhật ký thao tác nhân viên (2026-11-26), chỉ admin toàn quyền xem theo từng ngày. Giữ tên, vai trò lúc làm; `group` (MESSAGE, CONVERSATION, DEAL, ACCOUNT, VOUCHER, SETTINGS, AUTH, RESTORE), `action`, `summary` dễ đọc, `conversationId`. Không bao giờ chứa mật khẩu, token, khoá bí mật |
| `app_settings` | Cài đặt chung (2026-12-11, migration `20261211090000_app_settings`): khoá `key` -> chuỗi `value`. Hiện có `autoAssign` (`1` bật, `0` tắt tự chia việc). Admin toàn quyền đổi ở trang Cài đặt. Không lưu bí mật. |

Quan hệ chính: một khách có nhiều mã kênh và nhiều hội thoại (mỗi kênh một), một hội thoại có nhiều tin và nhiều đơn.

## Cột do database tự điền

Hai cột dưới đây do trigger trong database tính (migration `search_and_stats_indexes`), nên đúng cả khi chatbot ghi thẳng bằng `lich_su_db.py`. Không ghi tay vào chúng.

| Cột | Trigger | Dùng cho |
|---|---|---|
| `customers.searchText` | `customers_search_text`, chạy khi đổi `name`, `aliases`, `phone` | Ô tìm kiếm: tên, tên khác, SĐT viết thường, bỏ dấu. Hàm SQL `btt_bo_dau` phải khớp `khoaTimKiem` trong `common/text.ts` |
| `conversations.lastCustomerMessageAt` | `messages_last_customer`, chạy khi thêm tin `CUSTOMER` | Thống kê "khách nhắn tin trong kỳ" mà không quét bảng tin nhắn |

## Xoá mềm (2026-11-26, migration `20261126090000_soft_delete_reactions_activity`)

- `conversations.isAvailable`, `messages.isAvailable` (mặc định `true`), kèm `deletedAt`, `deletedById`. `false` = đã xoá: không hiện ở hộp thư, khung chat, tìm kiếm, Khách hàng, không được chia việc; chỉ admin toàn quyền thấy ở tab Khôi phục. Xoá hẳn ở đó mới xoá dòng khỏi database.
- Xoá hội thoại ẩn luôn các tin còn hiện với **cùng một** `deletedAt`; khôi phục hội thoại chỉ trả lại các tin có đúng mốc đó (tin đã xoá lẻ trước đó vẫn ẩn).
- Trigger `messages_revive_conversation`: khách nhắn tin mới (`senderType = CUSTOMER`) vào hội thoại đã xoá thì hội thoại hiện lại, tin cũ vẫn ẩn. Đúng cả khi chatbot ghi thẳng bằng `lich_su_db.py` (không cần sửa file đó: cột mới đều có mặc định).
- `messages.editedAt`: nhân viên đã sửa chữ. `messages.changedAt`: lần cuối tin bị sửa / xoá / khôi phục / thả biểu cảm; chatbot web/app đọc qua `/ingest/updates` (`changes`) để cập nhật phía khách. Chỉ mục `(conversationId, changedAt)`.
- Thống kê doanh thu vẫn tính đơn của hội thoại đã xoá mềm; chỉ xoá hẳn mới làm doanh thu giảm.

## Quảng cáo đồng loạt (2026-11-30, migration `20261130090000_broadcasts`)

- `broadcasts`: một lần gửi (người gửi, chữ, ảnh dùng chung `imagePath`, `status` RUNNING/DONE, đếm `total`/`sent`/`failed`). Ảnh lưu một lần, mọi tin của lần gửi trỏ cùng đường dẫn, nên xoá hẳn tin chỉ xoá file khi không còn tin hay lần gửi nào dùng (`ConversationsService.tepConDung`).
- `broadcast_recipients`: từng khách nhận (`conversationId` không có khoá ngoại để xoá hội thoại không làm mất lịch sử gửi), `status` PENDING/SENT/FAILED, `error`, `messageId`. Máy chủ khởi động lại khi đang gửi thì khách còn PENDING thành FAILED.
- `broadcast_templates` (migration `20261130150000_broadcast_templates`): mẫu quảng cáo dùng chung (chữ, ảnh dùng chung đường dẫn, `useCount`, `lastUsedAt`). Lưu khi bấm Lưu mẫu hoặc tự lưu sau mỗi lần gửi; trùng chữ + ảnh thì chỉ tăng lượt dùng. Ảnh mẫu xem qua `/files/:id` ký bằng id mẫu.
- Không đổi bảng chatbot ghi thẳng, không cần sửa `lich_su_db.py`.

## Kho sticker

Migration `20261119090627_sticker_library` thêm bảng `stickers`: tên, đường dẫn WebP/GIF riêng tư, kích thước GIF, chiều rộng/cao, cờ ảnh động, trạng thái hoạt động và thời gian tạo. Chỉ admin được thêm/ẩn. Không sửa cấu trúc `messages`: mỗi lần gửi lưu một bản đính kèm độc lập, nên ẩn sticker không làm hỏng lịch sử. Không cần sửa SQL chatbot.

Migration `20261120023150_sticker_packs` (2026-11-20) thêm bảng `sticker_packs` (tệp sticker: tên duy nhất, `active`) và cột `stickers.packId` (cho phép trống, xoá tệp thì sticker về "chưa xếp tệp"). Migration `20261120070202_sticker_zalo_id` thêm `stickers.zaloStickerId` (cho phép trống): mã sticker có sẵn của Zalo, có thì gửi sang Zalo bằng sticker Zalo. Ẩn tệp thì mọi sticker trong tệp không hiện ở bảng chọn và không gửi được, nhưng vẫn giữ nguyên để hiện lại.

## Chat nội bộ (2026-12-08)

Migration `20261208083228_chat_noi_bo` thêm 4 bảng mới, không đổi bảng cũ, không cần sửa SQL chatbot. Tin nội bộ **không** nằm trong `messages`, nên không bao giờ ra phía khách và không lẫn vào thống kê.

- `internal_chats`: một hội thoại nội bộ. `isGroup`; `name` (nhóm, trống thì hiện tên gọi các thành viên "Minh, Mai, Quân"); `avatarPath` (ảnh nhóm); `directKey` duy nhất cho chat 1-1 ("<id nhỏ>:<id lớn>", 2 người chỉ có 1 chat); `dissolvedAt` (nhóm đã giải tán, tin vẫn giữ); `lastMessageAt` (trống = chat 1-1 vừa mở chưa nhắn, người kia chưa thấy).
- `internal_chat_members`: khoá (`chatId`, `userId`). `role` OWNER / DEPUTY / MEMBER (enum `InternalRole`), `muted`, `lastReadAt` (đếm chưa đọc, "Đã xem"), `joinedAt` (thứ tự tên nhóm mặc định). Rời nhóm hoặc bị xoá thì xoá dòng.
- `internal_messages`: `senderId` trống = dòng hệ thống ("Minh đã thêm Mai vào nhóm"); `replyToId`; `mentions` (id người được @, `all` = @Tất cả); 4 cột file như `messages`; `editedAt`, `recalledAt` (thu hồi: API trả chữ rỗng, file không còn link nhưng vẫn giữ trong nơi lưu), `pinnedAt`/`pinnedById` (chỉ ghim tin, không ghim hội thoại). Chỉ mục (`chatId`, `createdAt`) và (`chatId`, `pinnedAt`).
- `internal_reactions`: khoá (`messageId`, `userId`), `emoji` cùng 6 mã như biểu cảm tin khách.

## Vé máy bay (2026-12-31)

Migration `20261231032052_flight_tickets` thêm bảng `flight_tickets`, không đổi bảng cũ, không cần sửa SQL chatbot. Mỗi dòng là một mã đặt chỗ sale nhập cho một hội thoại: `airline`, `pnr`, `passengers` và `flights` (JSON, cấu trúc ở `common/ve-may-bay.ts`), `baggage`, `note`, `sentAt` (lần gửi khách gần nhất). Tin đã gửi và file đính kèm nằm ở `messages`. Migration `20261231060000_flight_ticket_app` thêm `sentData` (bản khách đang thấy trong app, chỉ đổi khi bấm gửi) và `sentMessageId` (tin mang ảnh / PDF vé gốc). Migration `20261231090000_flight_ticket_deal` thêm `dealId` (đơn tour chứa vé trong app, ghi khi bấm gửi; xoá đơn thì thành trống). Xoá hẳn hội thoại thì vé mất theo.

## Chỉ mục và dung lượng

Đo trên database thử 1 triệu tin, 20.000 khách (ngày 2026-11-06):

- 1 triệu tin chiếm khoảng 408 MB, cả database khoảng 510 MB. Gói Free của Supabase giới hạn 500 MB, nên tới cỡ này cần gói Pro hoặc chuyển tin cũ sang kho lưu trữ.
- Mở hội thoại (100 tin mới nhất) dùng `messages(conversationId, createdAt)`: khoảng 0,1 ms, không chậm đi khi bảng lớn.
- Hộp thư dùng `conversations(lastMessageAt)`, tìm khách dùng chỉ mục trigram GIN trên `customers.searchText` (extension `pg_trgm`).
- Tìm trong nội dung tin: chỉ mục toàn văn `messages_text_fts_idx` trên `btt_bo_dau(text)` (migration `sale_workflow`). Prisma không mô tả được chỉ mục biểu thức nên nó không có trong `schema.prisma`, migrate cũng không xoá nó.
- `ai_usage.createdAt` dùng BRIN vì bảng chỉ ghi nối đuôi: 24 kB thay cho 8,8 MB của B-tree.
- Chỉ mục lớn nhất là khoá chính `messages.id` (73 MB / 1 triệu tin) vì id lưu dạng chữ. Đổi sang kiểu `uuid` sẽ giảm khoảng một nửa nhưng phải đổi cả khoá ngoại và SQL của chatbot, chưa làm.
