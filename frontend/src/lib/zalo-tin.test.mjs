import assert from 'node:assert/strict';
import test from 'node:test';
import { tachTinZalo } from './zalo-tin.ts';

const URL_FB = 'https://cdn.fbsbx.com/v/t59.2708-21/9854_n.pdf/VN-TOKYO-25.03.pdf?_nc_cat=100&oe=6B339C5F';

test('tệp Trang Facebook gửi hiện thành thẻ tệp, tên lấy từ link', () => {
  assert.deepEqual(tachTinZalo(`[Trang gửi tệp: ${URL_FB}]`), { text: '', anh: [], tep: [{ ten: 'VN-TOKYO-25.03.pdf', url: URL_FB }] });
});

test('giữ chữ kèm theo và tên có sẵn; ảnh của Trang hiện thành ảnh', () => {
  assert.deepEqual(tachTinZalo(`Dạ em gửi [Trang gửi tệp "a.pdf": ${URL_FB}]`), { text: 'Dạ em gửi', anh: [], tep: [{ ten: 'a.pdf', url: URL_FB }] });
  assert.deepEqual(tachTinZalo('[Trang gửi ảnh: https://x/a.jpg]').anh, ['https://x/a.jpg']);
  assert.equal(tachTinZalo('[OA gửi tệp: https://z/tai?id=1]').tep[0].ten, null);
});
