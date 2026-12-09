import { createHmac } from 'crypto';
import { appSecretProof, bangNhau, chiaDoan, chuKyFacebookHopLe, docCuocTroChuyen, docTinCu, dongKhachFb, khoangNgayVN, laLoiGioiHan, locTheoKhoang, loiGraph, loiToken, mucDungApi, nhipTheoMucDung, phanTichFacebook, themNhatKy } from './facebook';

describe('hạn mức gọi API', () => {
  it('nhận ra lỗi hết hạn mức (ứng dụng, Trang, Messenger), không nhầm lỗi khác', () => {
    for (const code of [4, 17, 32, 613, 80001, 80006]) expect(laLoiGioiHan({ error: { code } })).toBe(true);
    for (const code of [100, 190, 10, 551]) expect(laLoiGioiHan({ error: { code } })).toBe(false);
    expect(laLoiGioiHan({})).toBe(false);
    expect(loiGraph({ error: { code: 4, message: 'Application request limit reached' } })).toMatch(/hết hạn mức gọi API/);
  });
  it('đọc mức đã dùng cao nhất từ các header của Meta', () => {
    const h: Record<string, string> = {
      'x-app-usage': '{"call_count":40,"total_time":12,"total_cputime":3}',
      'x-business-use-case-usage': '{"123":[{"type":"pages","call_count":91,"total_time":5,"total_cputime":2,"estimated_time_to_regain_access":0}]}',
    };
    expect(mucDungApi((t) => h[t] ?? null)).toEqual({ phanTram: 91, choPhut: 0 });
    expect(mucDungApi((t) => (t === 'x-app-usage' ? '{"call_count":100,"total_time":30}' : t === 'x-page-usage' ? 'hong' : null))).toEqual({ phanTram: 100, choPhut: 0 });
    expect(mucDungApi((t) => (t === 'x-business-use-case-usage' ? '{"1":[{"call_count":100,"estimated_time_to_regain_access":44}]}' : null))).toEqual({ phanTram: 100, choPhut: 44 });
    expect(mucDungApi(() => null)).toBeNull();
  });
  it('chậm dần theo mức đã dùng, từ 85% thì dừng', () => {
    expect(nhipTheoMucDung(null, 300)).toBe(300);
    expect(nhipTheoMucDung(30, 300)).toBe(300);
    expect(nhipTheoMucDung(60, 300)).toBe(2000);
    expect(nhipTheoMucDung(80, 300)).toBe(6000);
    expect(nhipTheoMucDung(85, 300)).toBe('dung');
    expect(nhipTheoMucDung(100, 300)).toBe('dung');
  });
});

describe('nhật ký lấy hội thoại cũ', () => {
  it('giữ tối đa N dòng mới nhất, không sửa mảng cũ', () => {
    let ds = themNhatKy([], { muc: 'tt', chu: 'a' }, new Date('2026-12-09T01:00:00Z'), 2);
    ds = themNhatKy(ds, { muc: 'tt', chu: 'b' }, undefined, 2);
    const cu = ds;
    ds = themNhatKy(ds, { muc: 'loi', chu: 'c' }, undefined, 2);
    expect(ds.map((d) => d.chu)).toEqual(['b', 'c']);
    expect(cu.map((d) => d.chu)).toEqual(['a', 'b']);
    expect(cu[0].gio).toBe('2026-12-09T01:00:00.000Z');
  });
  it('viết dòng từng khách: tin đã có, ảnh, lý do thiếu ảnh', () => {
    const goc = { thuTu: 3, tong: 10, ten: 'Lam', moi: false, tinFacebook: 20, tinThem: 0 };
    expect(dongKhachFb({ ...goc, anh: 'daCo' })).toEqual({ muc: 'tt', chu: '[3/10] Lam · khách đã có · 20 tin đều đã có, không thêm · ảnh đã có' });
    expect(dongKhachFb({ ...goc, anh: 'Khách ẩn ảnh' })).toMatchObject({ muc: 'canh', chu: expect.stringContaining('không có ảnh: Khách ẩn ảnh') });
    expect(dongKhachFb({ ...goc, moi: true, tinThem: 5, anh: 'co' })).toEqual({ muc: 'ok', chu: '[3/10] Lam · khách mới · thêm 5 tin (Facebook trả 20) · có ảnh' });
    expect(dongKhachFb({ ...goc, tinFacebook: 0, anh: 'co' }).chu).toContain('Facebook không trả tin nào');
  });
});

describe('khoangNgayVN', () => {
  it('đầu ngày và cuối ngày theo giờ Việt Nam', () => {
    const k = khoangNgayVN('2026-12-01', '2026-12-09');
    expect(k).toEqual({ tu: new Date('2026-11-30T17:00:00.000Z'), den: new Date('2026-12-09T16:59:59.999Z') });
  });
  it('bỏ trống một đầu, ngày sai, từ sau đến', () => {
    expect(khoangNgayVN(undefined, null)).toEqual({ tu: null, den: null });
    expect(khoangNgayVN('2026-02-31', null)).toBe('Ngày không hợp lệ');
    expect(khoangNgayVN('2026-12-09', '2026-12-01')).toMatch(/phải trước/);
  });
});

describe('locTheoKhoang', () => {
  const c = (id: string, iso: string) => ({ id, psid: id, ten: null, gio: new Date(iso) });
  const ds = [c('a', '2026-12-09T05:00:00Z'), c('b', '2026-12-05T05:00:00Z'), c('c', '2026-11-20T05:00:00Z'), c('d', '2026-11-01T05:00:00Z')];
  it('bỏ cuộc mới hơn "đến", dừng ở cuộc cũ hơn "từ"', () => {
    const r = locTheoKhoang(ds, new Date('2026-11-15T00:00:00Z'), new Date('2026-12-06T00:00:00Z'));
    expect(r.giu.map((x) => x.id)).toEqual(['b', 'c']);
    expect(r.het).toBe(true);
  });
  it('không giới hạn thì giữ hết', () => {
    expect(locTheoKhoang(ds, null, null)).toEqual({ giu: ds, het: false });
  });
});

describe('docCuocTroChuyen', () => {
  it('lấy người không phải Trang làm khách, bỏ mục thiếu id / giờ / khách', () => {
    const ds = docCuocTroChuyen(
      [
        { id: 't_1', updated_time: '2026-12-08T10:00:00+0000', participants: { data: [{ id: 'PAGE', name: 'BenThanh' }, { id: '123', name: ' Nguyễn Nhật Minh ' }] } },
        { id: 't_2', updated_time: '2026-12-08T10:00:00+0000', participants: { data: [{ id: 'PAGE' }] } },
        { updated_time: '2026-12-08T10:00:00+0000', participants: { data: [{ id: '9' }] } },
      ],
      'PAGE',
    );
    expect(ds).toEqual([{ id: 't_1', psid: '123', ten: 'Nguyễn Nhật Minh', gio: new Date('2026-12-08T10:00:00Z') }]);
    expect(docCuocTroChuyen(undefined, 'PAGE')).toEqual([]);
  });
});

describe('docTinCu', () => {
  it('xếp cũ trước, phân biệt tin khách / Trang, đọc ảnh, tệp, sticker, bỏ tin rỗng và link không https', () => {
    const tin = docTinCu(
      [
        { id: 'm_3', created_time: '2026-12-08T10:02:00+0000', from: { id: 'PAGE' }, message: 'Dạ em chào anh' },
        { id: 'm_2', created_time: '2026-12-08T10:01:00+0000', from: { id: '123' }, message: '', attachments: { data: [{ image_data: { url: 'https://x/a.jpg' } }, { name: 'a.pdf', file_url: 'https://x/a.pdf' }, { file_url: 'http://x/b' }] } },
        { id: 'm_1', created_time: '2026-12-08T10:00:00+0000', from: { id: '123' }, message: 'Tour Nhật còn chỗ không' },
        { id: 'm_4', created_time: '2026-12-08T10:03:00+0000', from: { id: '123' }, sticker: 'https://x/s.png' },
        { id: 'm_5', created_time: '2026-12-08T10:04:00+0000', from: { id: '123' }, message: '' },
      ],
      'PAGE',
    );
    expect(tin.map((t) => [t.mid, t.tuKhach])).toEqual([['m_1', true], ['m_2', true], ['m_3', false], ['m_4', true]]);
    expect(tin[1].tep).toEqual([{ loai: 'image', url: 'https://x/a.jpg', ten: null }, { loai: 'file', url: 'https://x/a.pdf', ten: 'a.pdf' }]);
    expect(tin[3].tep[0].loai).toBe('sticker');
  });
});

describe('chuKyFacebookHopLe', () => {
  const goc = '{"object":"page","entry":[]}';
  const dung = `sha256=${createHmac('sha256', 'bi-mat').update(goc).digest('hex')}`;
  it('đúng khoá, đúng nội dung thì nhận', () => expect(chuKyFacebookHopLe(dung, Buffer.from(goc), 'bi-mat')).toBe(true));
  it('sai khoá, sửa nội dung, thiếu header hoặc sai định dạng thì từ chối', () => {
    expect(chuKyFacebookHopLe(dung, goc, 'khoa-khac')).toBe(false);
    expect(chuKyFacebookHopLe(dung, `${goc} `, 'bi-mat')).toBe(false);
    expect(chuKyFacebookHopLe(undefined, goc, 'bi-mat')).toBe(false);
    expect(chuKyFacebookHopLe('sha1=abc', goc, 'bi-mat')).toBe(false);
    expect(chuKyFacebookHopLe(dung, goc, '')).toBe(false);
  });
});

describe('appSecretProof, bangNhau', () => {
  it('proof là HMAC-SHA256 của token bằng App Secret', () => {
    expect(appSecretProof('tok', 'sec')).toBe(createHmac('sha256', 'sec').update('tok').digest('hex'));
  });
  it('so mã xác minh', () => {
    expect(bangNhau('abc', 'abc')).toBe(true);
    expect(bangNhau('abc', 'abd')).toBe(false);
    expect(bangNhau('abc', undefined)).toBe(false);
    expect(bangNhau('', '')).toBe(false);
  });
});

describe('phanTichFacebook', () => {
  const goi = (messaging: unknown[]) => ({ object: 'page', entry: [{ id: 'PAGE', time: 1, messaging }] });
  it('tin chữ của khách, kèm trích dẫn', () => {
    expect(phanTichFacebook(goi([{ sender: { id: 'U1' }, recipient: { id: 'PAGE' }, timestamp: 1, message: { mid: 'm1', text: ' Tour Thái ', reply_to: { mid: 'm0' } } }]))).toEqual([
      { loai: 'khach', psid: 'U1', mid: 'm1', text: 'Tour Thái', tep: [], traLoiMid: 'm0' },
    ]);
  });
  it('ảnh, sticker, tệp; bỏ link không phải https', () => {
    const [e] = phanTichFacebook(goi([{ sender: { id: 'U1' }, recipient: { id: 'PAGE' }, message: { mid: 'm2', attachments: [
      { type: 'image', payload: { url: 'https://cdn/a.jpg' } },
      { type: 'image', payload: { url: 'https://cdn/s.png', sticker_id: 369239263222822 } },
      { type: 'file', payload: { url: 'https://cdn/b.pdf' }, title: 'b.pdf' },
      { type: 'image', payload: { url: 'http://khong-an-toan' } },
    ] } }]));
    expect(e).toMatchObject({ loai: 'khach', text: '', tep: [{ loai: 'image', url: 'https://cdn/a.jpg', ten: null }, { loai: 'sticker', url: 'https://cdn/s.png', ten: null }, { loai: 'file', url: 'https://cdn/b.pdf', ten: 'b.pdf' }] });
  });
  it('tin Trang gửi (echo): khách là người nhận, giữ app_id để bỏ tin chính hệ thống gửi', () => {
    expect(phanTichFacebook(goi([{ sender: { id: 'PAGE' }, recipient: { id: 'U1' }, message: { mid: 'm3', text: 'Dạ', is_echo: true, app_id: 123 } }]))).toEqual([
      { loai: 'trang', psid: 'U1', mid: 'm3', text: 'Dạ', tep: [], appId: '123' },
    ]);
  });
  it('bấm nút thành tin chữ; bỏ đã xem, đã nhận, cảm xúc, tin rỗng, object khác', () => {
    expect(phanTichFacebook(goi([
      { sender: { id: 'U1' }, recipient: { id: 'PAGE' }, timestamp: 5, postback: { title: 'Bắt đầu', payload: 'GET_STARTED', mid: 'p1' } },
      { sender: { id: 'U1' }, recipient: { id: 'PAGE' }, read: { watermark: 1 } },
      { sender: { id: 'U1' }, recipient: { id: 'PAGE' }, delivery: { mids: ['x'] } },
      { sender: { id: 'U1' }, recipient: { id: 'PAGE' }, reaction: { mid: 'm1', action: 'react', emoji: '❤' } },
      { sender: { id: 'U1' }, recipient: { id: 'PAGE' }, message: { mid: 'm9' } },
    ]))).toEqual([{ loai: 'khach', psid: 'U1', mid: 'p1', text: 'Bắt đầu', tep: [], traLoiMid: null }]);
    expect(phanTichFacebook({ object: 'instagram', entry: [] })).toEqual([]);
    expect(phanTichFacebook(null)).toEqual([]);
  });
});

describe('chiaDoan', () => {
  it('tin ngắn giữ nguyên, tin dài cắt ở xuống dòng hoặc khoảng trắng, không đoạn nào quá giới hạn', () => {
    expect(chiaDoan('chào', 10)).toEqual(['chào']);
    expect(chiaDoan('aaaa bbbb cccc', 10)).toEqual(['aaaa bbbb', 'cccc']);
    expect(chiaDoan('aaaaaa\nbbbbbbbbb', 10)).toEqual(['aaaaaa', 'bbbbbbbbb']);
    expect(chiaDoan('x'.repeat(25), 10)).toEqual(['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)]);
  });
});

describe('loiGraph', () => {
  it('đổi mã lỗi thường gặp thành câu dễ hiểu', () => {
    expect(loiGraph({ error: { code: 190, message: 'Invalid OAuth' } })).toMatch(/token không hợp lệ/);
    expect(loiGraph({ error: { code: 100, message: 'Invalid appsecret_proof provided' } })).toMatch(/App Secret/);
    expect(loiGraph({ error: { code: 10, error_subcode: 2018278, message: 'outside window' } })).toMatch(/24 giờ/);
    expect(loiGraph({ error: { code: 200, message: 'Requires pages_messaging' } })).toMatch(/pages_messaging/);
    expect(loiGraph({ error: { code: 1, message: 'Lạ' } })).toBe('Facebook báo lỗi 1: Lạ');
    expect(loiGraph({})).toMatch(/định dạng/);
  });
});

describe('loiToken', () => {
  const tot = { is_valid: true, app_id: '999', type: 'PAGE', profile_id: '123', scopes: ['pages_messaging', 'pages_manage_metadata', 'pages_show_list'] };
  it('token Trang đúng ứng dụng, đúng Trang, đủ quyền thì dùng được', () => expect(loiToken(tot, '999', '123')).toBeNull());
  it('nhận Trang qua granular_scopes khi không có profile_id', () => {
    expect(loiToken({ ...tot, profile_id: undefined, granular_scopes: [{ scope: 'pages_messaging', target_ids: ['123'] }] }, '999', '123')).toBeNull();
  });
  it('báo từng lỗi dễ hiểu', () => {
    expect(loiToken({ ...tot, is_valid: false }, '999', '123')).toMatch(/hết hạn/);
    expect(loiToken({ ...tot, app_id: '111' }, '999', '123')).toMatch(/ứng dụng khác/);
    expect(loiToken({ ...tot, type: 'USER' }, '999', '123')).toMatch(/token người dùng/);
    expect(loiToken({ ...tot, profile_id: '456' }, '999', '123')).toMatch(/Trang khác \(ID 456\)/);
    expect(loiToken({ ...tot, scopes: ['pages_messaging'] }, '999', '123')).toMatch(/pages_manage_metadata/);
  });
  it('lỗi thiếu quyền (mã 100) thành câu ngắn, không dán nguyên đoạn tiếng Anh dài', () => {
    expect(loiGraph({ error: { code: 100, message: '(#100) Object does not exist, cannot be loaded due to missing permission. Refer to https://x' } })).toBe('Ứng dụng chưa có đủ quyền cho thao tác này ((#100) Object does not exist, cannot be loaded due to missing permission).');
  });
});
