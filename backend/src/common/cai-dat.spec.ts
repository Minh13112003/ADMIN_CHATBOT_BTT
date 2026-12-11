import { tuDongChiaLaiBat } from './cai-dat';

describe('tuDongChiaLaiBat', () => {
  it('mặc định bật khi chưa đặt gì', () => {
    expect(tuDongChiaLaiBat(null, undefined)).toBe(true);
    expect(tuDongChiaLaiBat(undefined, '')).toBe(true);
  });
  it('theo .env khi database chưa có', () => {
    expect(tuDongChiaLaiBat(null, '0')).toBe(false);
    expect(tuDongChiaLaiBat(null, 'OFF')).toBe(false);
    expect(tuDongChiaLaiBat(null, '1')).toBe(true);
  });
  it('giá trị admin đặt ở database thắng .env', () => {
    expect(tuDongChiaLaiBat('0', '1')).toBe(false);
    expect(tuDongChiaLaiBat('1', '0')).toBe(true);
    expect(tuDongChiaLaiBat('false', undefined)).toBe(false);
  });
});
