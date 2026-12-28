import { AttachmentsService } from '../storage/attachments.service';
import { FacebookService, GioiHanFbError } from './facebook.service';

describe('FacebookService.hoSoKhach', () => {
  const tao = () => {
    const svc = new FacebookService({} as never, { get: () => '' } as never, {} as never);
    jest.spyOn(svc, 'doc').mockResolvedValue({ pageAccessToken: 'tok', appSecret: 'sec' });
    return svc;
  };
  const tra = (...cacLan: Array<Record<string, unknown>>) => {
    const f = jest.fn();
    for (const j of cacLan) f.mockResolvedValueOnce({ ok: !j.error, json: async () => j });
    global.fetch = f as never;
    return f;
  };
  const fieldsCuaLan = (f: jest.Mock, i: number) => new URL(f.mock.calls[i][0]).searchParams.get('fields');

  it('khi tắt lấy ảnh, vẫn đọc tên và bỏ qua API ảnh', async () => {
    const svc = tao();
    jest.mocked(svc.doc).mockResolvedValue({ pageAccessToken: 'tok', appSecret: 'sec', layAnhKhach: 'false' });
    const f = tra({ name: 'An', profile_pic: 'https://fb/a.jpg' });

    expect(await svc.hoSoKhach('U1')).toEqual({ ten: 'An', anh: null, lyDoAnh: 'đã tắt lấy ảnh đại diện' });
    expect(fieldsCuaLan(f, 0)).toBe('name,first_name,last_name');
    expect(await svc.hoSoKhach('U1', true)).toMatchObject({ ten: null, anh: null });
    expect(f).toHaveBeenCalledTimes(1);
    expect(svc.daThuAnhChua('U1')).toBe(false);
    expect((await svc.trangThai()).anhDaiDien.khongAnh).toBe(0);
  });

  it('lấy được cả tên và ảnh ngay lần đầu', async () => {
    const f = tra({ name: 'Trần Thị Bình', profile_pic: 'https://fb/a.jpg' });
    expect(await tao().hoSoKhach('U1')).toEqual({ ten: 'Trần Thị Bình', anh: 'https://fb/a.jpg', lyDoAnh: null });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('Meta từ chối trường "name" thì thử lại với ít trường hơn, ghép họ + tên', async () => {
    const f = tra({ error: { code: 100, message: '(#100) Tried accessing nonexisting field (name)' } }, { first_name: 'Bình', last_name: 'Trần', profile_pic: 'https://fb/a.jpg' });
    expect(await tao().hoSoKhach('U1')).toMatchObject({ ten: 'Trần Bình', anh: 'https://fb/a.jpg' });
    expect(fieldsCuaLan(f, 1)).toBe('first_name,last_name,profile_pic');
  });

  it('không được tên thì vẫn lấy ảnh', async () => {
    tra(
      { error: { code: 100, message: 'Requires permission' } },
      { error: { code: 100, message: 'Requires permission' } },
      { profile_pic: 'https://fb/a.jpg' },
      { data: [] },
    );
    expect(await tao().hoSoKhach('U1')).toMatchObject({ ten: null, anh: 'https://fb/a.jpg' });
  });

  it('hồ sơ bị từ chối ("Unsupported get request") thì lấy tên từ danh sách cuộc trò chuyện của Trang', async () => {
    const f = tra(
      ...Array.from({ length: 4 }, () => ({ error: { code: 100, message: '(#100) Unsupported get request. Object with ID 1 does not exist, cannot be loaded due to missing permission' } })),
      { data: [{ participants: { data: [{ id: 'PAGE', name: 'BenThanh Tourist' }, { id: 'U1', name: 'Lam Nguyễn' }] } }] },
      { error: { code: 100, message: 'Unsupported get request' } },
    );
    expect(await tao().hoSoKhach('U1')).toMatchObject({ ten: 'Lam Nguyễn', anh: null });
    const u = new URL(f.mock.calls[4][0]);
    expect(u.pathname).toMatch(/\/me\/conversations$/);
    expect(u.searchParams.get('user_id')).toBe('U1');
  });

  it('hồ sơ bị từ chối nhưng đường /picture mở được thì lấy ảnh; ảnh mặc định (hình bóng) thì bỏ', async () => {
    const tu = (data: Record<string, unknown>) => [
      ...Array.from({ length: 4 }, () => ({ error: { code: 100, message: 'Unsupported get request' } })),
      { data: [{ participants: { data: [{ id: 'U1', name: 'Lam' }] } }] },
      { data },
    ];
    const f = tra(...tu({ url: 'https://scontent/a.jpg', is_silhouette: false }));
    expect(await tao().hoSoKhach('U1')).toMatchObject({ ten: 'Lam', anh: 'https://scontent/a.jpg' });
    expect(new URL(f.mock.calls[5][0]).pathname).toMatch(/\/U1\/picture$/);
    tra(...tu({ url: 'https://scontent/mac-dinh.jpg', is_silhouette: true }));
    expect(await tao().hoSoKhach('U1')).toMatchObject({ ten: 'Lam', anh: null });
  });

  it('bị từ chối hết thì trả rỗng, không ném lỗi, và nhớ lý do để trang Kênh kết nối hiện', async () => {
    tra(...Array.from({ length: 6 }, () => ({ error: { code: 200, message: 'Requires pages_read_engagement' } })));
    const svc = tao();
    expect(await svc.hoSoKhach('U1')).toMatchObject({ ten: null, anh: null });
    const t = await svc.trangThai();
    expect(t.loiHoSoGanNhat?.lyDo).toMatch(/pages_read_engagement/);
  });

  it('chế độ nhẹ (lấy hội thoại cũ) gọi tối đa 2 lần, và hết hạn mức thì ném lỗi để dừng cả đợt', async () => {
    const f = tra({ error: { code: 100, message: 'Unsupported get request' } }, { data: { url: 'https://scontent/a.jpg', is_silhouette: false } });
    expect(await tao().hoSoKhach('U1', true)).toEqual({ ten: null, anh: 'https://scontent/a.jpg', lyDoAnh: null });
    expect(f).toHaveBeenCalledTimes(2);
    tra({ error: { code: 4, message: 'Application request limit reached' } });
    const svc = tao();
    await expect(svc.hoSoKhach('U1', true)).rejects.toBeInstanceOf(GioiHanFbError);
    expect(svc.mucDung?.phanTram).toBe(100);
  });

  it('chế độ thường (webhook) hết hạn mức thì ngừng hỏi tiếp, trả rỗng, không ném lỗi', async () => {
    const f = tra({ error: { code: 4, message: 'Application request limit reached' } });
    expect(await tao().hoSoKhach('U1')).toMatchObject({ ten: null, anh: null });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('chỉ nhận ảnh https', async () => {
    tra({ name: 'An', profile_pic: 'http://khong-an-toan/a.jpg' });
    expect(await tao().hoSoKhach('U1')).toEqual({ ten: 'An', anh: null, lyDoAnh: 'Facebook trả link ảnh không dùng được' });
  });
});

describe('FacebookService.taiTep', () => {
  const pdf = (mb: number) => Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(mb * 1024 * 1024)]);
  const ok = (b: Buffer) => ({ ok: true, headers: new Headers({ 'content-length': String(b.length) }), arrayBuffer: async () => b });
  const tao = () => {
    const upload = jest.fn().mockResolvedValue(undefined);
    return { upload, svc: new FacebookService({} as never, { get: () => '' } as never, new AttachmentsService({ upload } as never, {} as never)) };
  };

  it('PDF 22 MB (trên mức tải lên của trang) vẫn lưu về máy chủ, lỗi thoáng qua thì thử lại một lần', async () => {
    const f = jest.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce(ok(pdf(22)));
    global.fetch = f as never;
    const { svc, upload } = tao();
    expect(await svc.taiTep('https://cdn/a.pdf', 'TOKYO.pdf')).toMatchObject({ type: 'application/pdf', name: 'TOKYO.pdf' });
    expect(f).toHaveBeenCalledTimes(2);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('quá 30 MB thì không thử lại, trả null', async () => {
    const f = jest.fn().mockResolvedValue({ ok: true, headers: new Headers({ 'content-length': String(31 * 1024 * 1024) }) });
    global.fetch = f as never;
    expect(await tao().svc.taiTep('https://cdn/a.pdf')).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });
});
