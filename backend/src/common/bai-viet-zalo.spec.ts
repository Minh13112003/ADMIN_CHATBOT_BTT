import { BAI_LINK_MAC_DINH, TEN_ANH_BAI, baiDeSua, dungBaiViet, ghepBaiSua, htmlSangChu, lamSachHtmlBai, moTaTuNoiDung } from './bai-viet-zalo';

describe('dungBaiViet', () => {
  const ok = { title: 'Tour Đà Lạt', author: 'Sale A', description: 'Mô tả', coverUrl: 'https://a.vn/b.jpg', blocks: [{ type: 'text', content: 'Xin chào' }, { type: 'image', url: 'https://a.vn/c.jpg' }] };
  it('luôn tạo ở trạng thái ẩn, chỉ chữ và ảnh', () => {
    const r = dungBaiViet(ok);
    expect('body' in r && r.body).toMatchObject({ type: 'normal', status: 'hide', tracking_link: BAI_LINK_MAC_DINH, cover: { cover_type: 'photo', photo_url: 'https://a.vn/b.jpg' } });
    expect('body' in r && r.body.body).toEqual([{ type: 'text', content: 'Xin chào' }, { type: 'image', url: 'https://a.vn/c.jpg' }]);
  });
  it('bỏ đoạn chữ trống, báo lỗi khi hết nội dung', () => {
    expect(dungBaiViet({ ...ok, blocks: [{ type: 'text', content: '   ' }] })).toEqual({ loi: 'Thêm ít nhất một đoạn chữ hoặc một ảnh vào nội dung' });
  });
  it('từ chối ảnh không phải https, link javascript, khối lạ', () => {
    expect('loi' in dungBaiViet({ ...ok, coverUrl: 'http://a.vn/b.jpg' })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, coverUrl: 'javascript:alert(1)' })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, blocks: [{ type: 'image', url: 'ftp://x/y.jpg' }] })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, blocks: [{ type: 'product', url: 'https://a.vn' }] })).toBe(true);
  });
  it('giới hạn tiêu đề 150, tác giả 50, mô tả 300', () => {
    expect('loi' in dungBaiViet({ ...ok, title: 'a'.repeat(151) })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, author: 'a'.repeat(51) })).toBe(true);
    expect('loi' in dungBaiViet({ ...ok, description: 'a'.repeat(301) })).toBe(true);
    expect('body' in dungBaiViet({ ...ok, title: 'a'.repeat(150), author: 'a'.repeat(50), description: 'a'.repeat(300) })).toBe(true);
  });
  it('thiếu tiêu đề hoặc tác giả thì báo lỗi', () => {
    expect(dungBaiViet({ ...ok, title: ' ' })).toEqual({ loi: 'Nhập tiêu đề bài viết' });
    expect(dungBaiViet({ ...ok, author: '' })).toEqual({ loi: 'Nhập tên tác giả' });
  });
});

describe('htmlSangChu', () => {
  it('bỏ thẻ p, giữ ngắt đoạn', () => {
    expect(htmlSangChu('<p>Một</p>\n\n<p>Hai</p>')).toBe('Một\n\nHai');
  });
  it('đổi br thành xuống dòng, bỏ thẻ khác và giải mã ký tự', () => {
    expect(htmlSangChu('<p>A &amp; B<br/>C <b>đậm</b> &lt;x&gt;</p>')).toBe('A & B\nC đậm <x>');
  });
  it('bỏ cả thẻ script lạ, chỉ còn chữ', () => {
    expect(htmlSangChu('<p onclick="x()">Chào</p>')).toBe('Chào');
  });
  it('chữ thường không đổi', () => {
    expect(htmlSangChu('Không có thẻ')).toBe('Không có thẻ');
  });
});

describe('lamSachHtmlBai', () => {
  it('giữ thẻ định dạng, bỏ thuộc tính', () => {
    expect(lamSachHtmlBai('<p style="color:red">Xin <b class="x">chào</b> <i>bạn</i> <u>nhé</u><br/>dòng 2</p><blockquote onclick="x()">Trích</blockquote>'))
      .toBe('<p>Xin <b>chào</b> <i>bạn</i> <u>nhé</u><br>dòng 2</p><blockquote>Trích</blockquote>');
  });
  it('bỏ script, style, thẻ lạ, link; mã hoá dấu < lẻ', () => {
    expect(lamSachHtmlBai('<script>alert(1)</script><style>p{}</style><p>a < b & c</p><a href="javascript:x">bấm</a><img src=x onerror=y><div>khối</div>'))
      .toBe('<p>a &lt; b &amp; c</p>bấmkhối');
  });
  it('giữ ký tự đã mã hoá', () => {
    expect(lamSachHtmlBai('<p>A &amp; B &nbsp; &#39;</p>')).toBe('<p>A &amp; B &nbsp; &#39;</p>');
  });
  it('mô tả để trống thì lấy đoạn chữ đầu bài, bài chỉ có ảnh thì lấy tiêu đề', () => {
    const goc = { title: 'Tiêu đề', author: 'A', description: ' ', coverUrl: 'https://a.vn/b.jpg' };
    const moTa = (blocks: { type: string; content?: string; url?: string }[]) => {
      const r = dungBaiViet({ ...goc, blocks });
      return 'body' in r ? (r.body.description as string) : r.loi;
    };
    expect(moTa([{ type: 'text', content: 'Dòng 1<br>Dòng <b>2</b>' }])).toBe('Dòng 1 Dòng 2');
    expect(moTa([{ type: 'text', content: '<p>Đoạn 1</p><p>Đoạn 2</p>' }])).toBe('Đoạn 1');
    expect(moTa([{ type: 'image', url: 'https://a.vn/c.jpg' }])).toBe('Tiêu đề');
    expect(moTa([{ type: 'text', content: 'a'.repeat(300) }])).toBe('a'.repeat(300));
    expect(moTa([{ type: 'text', content: 'a'.repeat(296) + '🌊bbb' }])).toBe('a'.repeat(296) + '...');
  });

  it('moTaTuNoiDung lấy đoạn đầu tới dòng trống, bỏ khối ảnh', () => {
    expect(moTaTuNoiDung(['', 'Dòng 1\nDòng 2\n\nĐoạn sau'])).toBe('Dòng 1 Dòng 2');
    expect(moTaTuNoiDung(['', ''])).toBe('');
    expect(moTaTuNoiDung(['a'.repeat(301)])).toBe('a'.repeat(297) + '...');
  });

  it('dungBaiViet làm sạch khối chữ, bỏ khối chỉ có thẻ rỗng', () => {
    const r = dungBaiViet({ title: 'T', author: 'A', description: '', coverUrl: 'https://a.vn/b.jpg', blocks: [{ type: 'text', content: '<p><br></p>' }, { type: 'text', content: '<p onclick="x">Hi <b>đậm</b></p>' }] });
    expect('body' in r && r.body.body).toEqual([{ type: 'text', content: '<p>Hi <b>đậm</b></p>' }]);
  });
});

describe('TEN_ANH_BAI', () => {
  it('chỉ nhận uuid.jpg', () => {
    expect(TEN_ANH_BAI.test('0f8fad5b-d9cb-469f-a165-70867728950e.jpg')).toBe(true);
    expect(TEN_ANH_BAI.test('../.env')).toBe(false);
    expect(TEN_ANH_BAI.test('0f8fad5b-d9cb-469f-a165-70867728950e.svg')).toBe(false);
  });
});

describe('baiDeSua', () => {
  it('lấy chữ đã làm sạch, ảnh https, bỏ khối rỗng', () => {
    const r = baiDeSua({
      title: 'A &amp; B', author: 'BTT', description: 'mô tả', cover: { photo_url: 'https://x.vn/a.jpg' },
      body: [
        { type: 'text', content: '<p style="x">Xin <b>chào</b></p>' },
        { type: 'text', content: '<p><br></p>' },
        { type: 'image', url: 'https://x.vn/b.jpg' },
        { type: 'image', url: 'http://x.vn/c.jpg' },
      ],
    });
    expect(r.title).toBe('A & B');
    expect(r.coverUrl).toBe('https://x.vn/a.jpg');
    expect(r.blocks).toEqual([{ type: 'text', content: '<p>Xin <b>chào</b></p>' }, { type: 'image', url: 'https://x.vn/b.jpg' }]);
    expect(r.khongHoTro).toEqual([]);
    expect(r.matDinhDang).toBe(false);
  });

  it('báo khối chưa hỗ trợ và định dạng sẽ mất', () => {
    const r = baiDeSua({ body: [{ type: 'video', video_id: '1' }, { type: 'product', id: '2' }, { type: 'text', content: '<p><a href="https://x.vn">link</a></p>' }] });
    expect(r.khongHoTro).toEqual(['video', 'thẻ sản phẩm']);
    expect(r.matDinhDang).toBe(true);
    expect(r.coverUrl).toBe('');
  });

  it('span không tính là mất định dạng', () => {
    expect(baiDeSua({ body: [{ type: 'text', content: '<p><span>chữ</span></p>' }] }).matDinhDang).toBe(false);
  });
});

describe('ghepBaiSua', () => {
  it('giữ trạng thái, bình luận, link theo dõi của bài cũ', () => {
    const moi = { title: 'T', status: 'hide', comment: 'show', tracking_link: BAI_LINK_MAC_DINH, related_medias: [] };
    const r = ghepBaiSua('abc', moi, { status: 'show', comment: 'hide', tracking_link: 'https://btt.vn/x', related_medias: ['m'] });
    expect(r).toMatchObject({ id: 'abc', title: 'T', status: 'show', comment: 'hide', tracking_link: 'https://btt.vn/x', related_medias: ['m'] });
  });

  it('bài cũ thiếu thông tin thì để ẩn và dùng link mặc định', () => {
    const r = ghepBaiSua('abc', { tracking_link: BAI_LINK_MAC_DINH }, {});
    expect(r).toMatchObject({ status: 'hide', comment: 'show', tracking_link: BAI_LINK_MAC_DINH, related_medias: [] });
  });
});
