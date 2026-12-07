import { useEffect } from 'react';

/*
 * Điện thoại mở bàn phím (chủ dự án báo 2026-12-07: bấm vào ô nhập thì cả trang "chạy" theo ô nhập,
 * thanh trên cùng và các nút khác biến mất).
 * - Android Chrome: thẻ viewport đã có interactive-widget=resizes-content nên trang tự co lại, hàm này chỉ đặt cờ.
 * - iPhone Safari không co trang mà cuộn cả trang lên. Ở đây đặt chiều cao và vị trí khung app đúng bằng
 *   phần màn hình còn thấy (visualViewport), CSS ở globals.css (--vv-h, --vv-top) nên thanh trên vẫn ở chỗ cũ.
 * Đang phóng to bằng 2 ngón thì không can thiệp, để người dùng kéo xem bình thường.
 */
export function useKhungNhin() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let khung = 0;
    const capNhat = () => {
      cancelAnimationFrame(khung);
      khung = requestAnimationFrame(() => {
        if (Math.abs(vv.scale - 1) > 0.01) {
          root.style.removeProperty('--vv-h');
          root.style.removeProperty('--vv-top');
          return;
        }
        root.style.setProperty('--vv-h', `${Math.round(vv.height)}px`);
        root.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
      });
    };
    capNhat();
    vv.addEventListener('resize', capNhat);
    vv.addEventListener('scroll', capNhat);
    return () => {
      cancelAnimationFrame(khung);
      vv.removeEventListener('resize', capNhat);
      vv.removeEventListener('scroll', capNhat);
      root.style.removeProperty('--vv-h');
      root.style.removeProperty('--vv-top');
    };
  }, []);
}
