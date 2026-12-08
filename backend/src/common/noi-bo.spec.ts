import {
  canBao,
  chuanHoaEmail,
  chuanHoaTenNhom,
  khoaChat1v1,
  khopTimKiem,
  loiRoiNhom,
  loiSoNguoiNhom,
  loiSuaTinNoiBo,
  quanLyDuoc,
  tenGoi,
  tenNhomMacDinh,
  timNhacTen,
  xoaThanhVienDuoc,
} from './noi-bo';

describe('chat nội bộ', () => {
  it('khoá chat 1-1 giống nhau dù ai mở trước', () => {
    expect(khoaChat1v1('b', 'a')).toBe('a:b');
    expect(khoaChat1v1('a', 'b')).toBe('a:b');
  });

  it('tên nhóm mặc định chỉ lấy tên, không lấy họ', () => {
    expect(tenGoi('  Nguyễn Nhật  Minh ')).toBe('Minh');
    expect(tenNhomMacDinh(['Nguyễn Nhật Minh', 'Phạm Ngọc Mai', 'Võ Minh Quân'])).toBe('Minh, Mai, Quân');
  });

  it('tên nhóm trống thì dùng mặc định, dài thì cắt', () => {
    expect(chuanHoaTenNhom('   ')).toBeNull();
    expect(chuanHoaTenNhom(undefined)).toBeNull();
    expect(chuanHoaTenNhom('  Nhóm   Sale ')).toBe('Nhóm Sale');
    expect(chuanHoaTenNhom('x'.repeat(80))).toHaveLength(60);
  });

  it('chỉ nhận Gmail đầy đủ', () => {
    expect(chuanHoaEmail(' Mai.Digital@Gmail.com ')).toBe('mai.digital@gmail.com');
    expect(chuanHoaEmail('mai.digital')).toBeNull();
    expect(chuanHoaEmail('mai@gmail')).toBeNull();
  });

  it('nhóm tối thiểu 3 người', () => {
    expect(loiSoNguoiNhom(2)).toMatch(/ít nhất 3/);
    expect(loiSoNguoiNhom(3)).toBeNull();
    expect(loiSoNguoiNhom(101)).toMatch(/tối đa/);
  });

  it('quyền Chủ nhóm và Phó nhóm', () => {
    expect(quanLyDuoc('OWNER')).toBe(true);
    expect(quanLyDuoc('DEPUTY')).toBe(true);
    expect(quanLyDuoc('MEMBER')).toBe(false);
    expect(xoaThanhVienDuoc('OWNER', 'DEPUTY')).toBe(true);
    expect(xoaThanhVienDuoc('OWNER', 'OWNER')).toBe(false);
    expect(xoaThanhVienDuoc('DEPUTY', 'MEMBER')).toBe(true);
    expect(xoaThanhVienDuoc('DEPUTY', 'DEPUTY')).toBe(false);
    expect(xoaThanhVienDuoc('MEMBER', 'MEMBER')).toBe(false);
    expect(loiRoiNhom('OWNER')).toMatch(/chuyển chủ nhóm/);
    expect(loiRoiNhom('DEPUTY')).toBeNull();
  });

  it('nhắc tên: đúng họ tên, không nhầm người có tên là phần đầu của tên khác, @Tất cả', () => {
    const tv = [
      { id: 'minh', fullName: 'Nguyễn Nhật Minh' },
      { id: 'thao', fullName: 'Trần Thị Thảo' },
      { id: 'an', fullName: 'Lê An' },
      { id: 'anh', fullName: 'Lê Anh' },
    ];
    expect(timNhacTen('@Trần Thị Thảo gửi link nha', tv, 'minh')).toEqual(['thao']);
    expect(timNhacTen('@tran thi thao ơi', tv, 'minh')).toEqual(['thao']);
    expect(timNhacTen('@Lê Anh xem giúp', tv, 'minh')).toEqual(['anh']);
    expect(timNhacTen('@Tất cả họp lúc 3h', tv, 'minh')).toEqual(['all']);
    expect(timNhacTen('@Nguyễn Nhật Minh tự nhắc mình', tv, 'minh')).toEqual([]);
    expect(timNhacTen('không ai cả', tv, 'minh')).toEqual([]);
  });

  it('tắt thông báo vẫn báo khi bị @ hoặc @Tất cả, không báo người gửi', () => {
    expect(canBao({ userId: 'a', muted: false }, 'b', [])).toBe(true);
    expect(canBao({ userId: 'a', muted: true }, 'b', [])).toBe(false);
    expect(canBao({ userId: 'a', muted: true }, 'b', ['a'])).toBe(true);
    expect(canBao({ userId: 'a', muted: true }, 'b', ['all'])).toBe(true);
    expect(canBao({ userId: 'b', muted: false }, 'b', ['all'])).toBe(false);
  });

  it('chỉ người gửi sửa / thu hồi được', () => {
    expect(loiSuaTinNoiBo({ senderId: 'a', recalledAt: null }, 'a', true)).toBeNull();
    expect(loiSuaTinNoiBo({ senderId: 'a', recalledAt: null }, 'b', false)).toMatch(/người gửi/);
    expect(loiSuaTinNoiBo({ senderId: null, recalledAt: null }, 'a', false)).toMatch(/người gửi/);
    expect(loiSuaTinNoiBo({ senderId: 'a', recalledAt: new Date() }, 'a', false)).toMatch(/thu hồi/);
    expect(loiSuaTinNoiBo({ senderId: 'a', recalledAt: null, attachmentPath: 'x' }, 'a', true)).toMatch(/file/);
  });

  it('tìm hội thoại theo tên nhóm, tên thành viên (bỏ dấu), email', () => {
    const tv = [{ fullName: 'Trần Thị Thảo', email: 'thao@gmail.com' }];
    expect(khopTimKiem('sale', 'Nhóm Sale Outbound', tv)).toBe(true);
    expect(khopTimKiem('thao', 'Nhóm Sale Outbound', tv)).toBe(true);
    expect(khopTimKiem('thao@gmail', 'X', tv)).toBe(true);
    expect(khopTimKiem('hùng', 'X', tv)).toBe(false);
  });
});
