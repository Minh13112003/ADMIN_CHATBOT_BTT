import { SO_ANH_CUNG_LUC, xepHangAnh } from './anh';

describe('xepHangAnh', () => {
  it('không chạy quá số ảnh cho phép cùng lúc, chạy hết theo thứ tự chờ', async () => {
    let dang = 0, caoNhat = 0;
    const thuTu: number[] = [];
    const viec = (i: number) => xepHangAnh(async () => {
      dang++; caoNhat = Math.max(caoNhat, dang);
      await new Promise((r) => setTimeout(r, 5));
      dang--; thuTu.push(i);
      return i;
    });
    expect(await Promise.all([0, 1, 2, 3, 4, 5].map(viec))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(caoNhat).toBe(SO_ANH_CUNG_LUC);
    expect(thuTu).toHaveLength(6);
  });

  it('việc lỗi vẫn trả chỗ cho việc sau', async () => {
    const loi = Array.from({ length: SO_ANH_CUNG_LUC }, () => xepHangAnh(async () => { throw new Error('hỏng'); }));
    await Promise.allSettled(loi);
    await expect(xepHangAnh(async () => 'xong')).resolves.toBe('xong');
  });
});
