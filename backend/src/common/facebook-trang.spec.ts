import { CHI_SO_BAI, docBaiViet, docBinhLuan, docChiSo, ganChiSo, gioHenDang, laIdFacebook, tenTuLink, thieuQuyenThem } from './facebook';

describe('dữ liệu bài viết và bình luận', () => {
  it('chặn mã lạ', () => {
    expect(laIdFacebook('123_456')).toBe(true);
    expect(laIdFacebook('123/../me')).toBe(false);
    expect(laIdFacebook('me')).toBe(false);
  });
  it('đọc bài viết', () => {
    const [b] = docBaiViet([{ id: '1_2', message: ' Chào ', created_time: '2026-12-01T00:00:00+0000', comments: { summary: { total_count: 3 } }, full_picture: 'javascript:x' }]);
    expect(b).toMatchObject({ noiDung: 'Chào', soBinhLuan: 3, anh: null });
  });
  it('đọc bình luận kèm trả lời, nhận ra tin của Trang', () => {
    const [c] = docBinhLuan([{ id: '2_3', message: 'Giá?', from: { id: '9', name: 'An' }, can_reply_privately: true, comments: { data: [{ id: '2_4', from: { id: 'P', name: 'BTT' }, message: 'Dạ' }] } }, {}], 'P');
    expect(c).toMatchObject({ nguoi: 'An', cuaTrang: false, nhanRiengDuoc: true });
    expect(c.traLoi[0].cuaTrang).toBe(true);
  });
});

describe('gioHenDang', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  it('chỉ nhận từ 10 phút đến 30 ngày sau', () => {
    expect(gioHenDang('2026-12-14T10:30:00Z', now)).toBe(Date.parse('2026-12-14T10:30:00Z') / 1000);
    expect(gioHenDang('2026-12-14T10:05:00Z', now)).toContain('10 phút');
    expect(gioHenDang('2027-01-20T10:00:00Z', now)).toContain('30 ngày');
    expect(gioHenDang('abc', now)).toContain('không hợp lệ');
  });
});

describe('số liệu Trang', () => {
  it('lấy giá trị cuối, cộng cảm xúc theo loại, thiếu thì null chứ không phải 0', () => {
    const so = docChiSo([
      { name: 'post_media_view', values: [{ value: 5 }, { value: 9 }] },
      { name: 'post_reactions_by_type_total', values: [{ value: { like: 3, love: 2 } }] },
      { name: 'post_clicks', values: [{ value: 0 }] },
    ]);
    expect(ganChiSo(CHI_SO_BAI, so)).toEqual({ luotXem: 9, nguoiXem: null, luotBam: 0, camXuc: 5 });
    expect(docChiSo(undefined)).toEqual({});
  });
  it('tên tệp lấy từ link Facebook khi Meta không gửi tên', () => {
    expect(tenTuLink('https://cdn.fbsbx.com/v/t59.2708-21/9_n.pdf/T%C3%B4ky%C3%B4-25.03.pdf?_nc_cat=1')).toBe('Tôkyô-25.03.pdf');
    expect(tenTuLink('https://cdn/tai?id=1')).toBeNull();
    expect(tenTuLink('https://cdn/%E0%A4%A.pdf')).toBeNull();
  });
  it('nhắc quyền còn thiếu, nhận cả granular_scopes', () => {
    const du = ['pages_show_list', 'pages_read_engagement', 'pages_read_user_content', 'pages_manage_engagement'];
    expect(thieuQuyenThem({ scopes: du })).toMatch(/quyền read_insights \(xem số liệu Trang\)\./);
    expect(thieuQuyenThem({ scopes: du, granular_scopes: [{ scope: 'read_insights' }] })).toBeNull();
  });
});
