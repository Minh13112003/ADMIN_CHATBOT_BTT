import { useEffect, useRef, useState } from 'react';
import { readTheme, THEME_EVENT, type ThemeSettings } from '@/lib/theme';

/** Cài đặt giao diện hiện tại, cập nhật ngay khi người dùng đổi ở trang Cài đặt hiển thị. */
export function useThemeSettings(): ThemeSettings {
  const [value, setValue] = useState(readTheme);
  useEffect(() => {
    const doc = () => setValue(readTheme());
    window.addEventListener(THEME_EVENT, doc);
    window.addEventListener('storage', doc);
    return () => {
      window.removeEventListener(THEME_EVENT, doc);
      window.removeEventListener('storage', doc);
    };
  }, []);
  return value;
}

function giamChuyenDong(t: ThemeSettings) {
  return t.reduceMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Tuyết rơi phủ cả trang (Mùa đông). Nhẹ máy: vẽ 1x (không theo độ nét màn hình), 30 khung/giây,
 * tối đa 90 bông, không đổ bóng; dừng khi tab ẩn. Không bắt chuột nên không cản bấm.
 * Tắt được ở Cài đặt hiển thị → "Hiệu ứng tuyết rơi", tự tắt khi bật "Giảm chuyển động".
 */
export function SnowFall() {
  const t = useThemeSettings();
  const bat = t.season === 'winter' && t.snow && !giamChuyenDong(t);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!bat || !cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    type Bong = { x: number; y: number; r: number; vy: number; pha: number; lac: number; a: number };
    const tao = (dau: boolean): Bong => ({ x: Math.random() * w, y: dau ? Math.random() * h : -10, r: 0.8 + Math.random() * 2.4, vy: 0.35 + Math.random() * 0.8, pha: Math.random() * 6.28, lac: 0.3 + Math.random() * 0.8, a: 0.5 + Math.random() * 0.45 });
    let bong: Bong[] = [];
    const doiCo = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w;
      cv.height = h;
      const can = Math.round(Math.min(90, w / 16));
      if (bong.length !== can) bong = Array.from({ length: can }, () => tao(true));
    };
    doiCo();
    const toi = document.documentElement.dataset.theme === 'dark';
    const ve = () => {
      ctx.clearRect(0, 0, w, h);
      for (const b of bong) {
        b.y += b.vy;
        b.pha += 0.012;
        b.x += Math.sin(b.pha) * b.lac * 0.4;
        if (b.y > h + 6) Object.assign(b, tao(false));
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, 6.283);
        // Nền sáng xanh băng: bông tuyết trắng có viền xanh rất nhạt để vẫn thấy được.
        ctx.fillStyle = `rgba(255,255,255,${b.a})`;
        ctx.fill();
        if (!toi) {
          ctx.strokeStyle = `rgba(90,150,215,${b.a * 0.35})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }
    };
    let raf = 0;
    let truoc = 0;
    const vong = (tg: number) => {
      if (tg - truoc >= 33) {
        truoc = tg;
        ve();
      }
      raf = requestAnimationFrame(vong);
    };
    raf = requestAnimationFrame(vong);
    window.addEventListener('resize', doiCo);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', doiCo);
      ctx.clearRect(0, 0, w, h);
    };
  }, [bat, t.mode]);

  if (!bat) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[35] h-full w-full" />;
}

/** Chim cánh cụt BenThanh: đội mũ len xanh, quàng khăn đỏ thương hiệu. */
export function Penguin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 92" className={className} role="img" aria-label="Chim cánh cụt đội mũ len, quàng khăn đỏ">
      <ellipse cx="40" cy="88" rx="22" ry="3.5" fill="#0e2742" opacity=".18" />
      <path d="M16 60c-6 4-9 10-8 13 4-1 8-5 10-9z" fill="#1b2a3d" />
      <path d="M64 60c6 4 9 10 8 13-4-1-8-5-10-9z" fill="#1b2a3d" />
      <ellipse cx="40" cy="56" rx="25" ry="30" fill="#1b2a3d" />
      <ellipse cx="40" cy="61" rx="17" ry="23" fill="#ffffff" />
      <ellipse cx="40" cy="31" rx="19" ry="17" fill="#1b2a3d" />
      <path d="M27 33c0-8 6-12 13-12s13 4 13 12c0 6-6 9-13 9s-13-3-13-9z" fill="#ffffff" />
      <circle cx="34" cy="31" r="3" fill="#1b2a3d" />
      <circle cx="46" cy="31" r="3" fill="#1b2a3d" />
      <circle cx="35" cy="30" r="1" fill="#fff" />
      <circle cx="47" cy="30" r="1" fill="#fff" />
      <circle cx="29" cy="37" r="2.6" fill="#ffb3c1" opacity=".8" />
      <circle cx="51" cy="37" r="2.6" fill="#ffb3c1" opacity=".8" />
      <path d="M36 36l4 5 4-5z" fill="#ff9f1c" />
      <path d="M21 22c2-11 10-16 19-16s17 5 19 16c-6-3-12-4-19-4s-13 1-19 4z" fill="#1d7cf2" />
      <rect x="20" y="19" width="40" height="6" rx="3" fill="#e6f4ff" />
      <circle cx="40" cy="5" r="5" fill="#ffffff" />
      <path d="M22 46c6 4 30 4 36 0v7c-6 4-30 4-36 0z" fill="#d0021b" />
      <path d="M50 50l7 15-6 1-5-14z" fill="#b30118" />
      <ellipse cx="31" cy="86" rx="7" ry="3" fill="#ff9f1c" />
      <ellipse cx="49" cy="86" rx="7" ry="3" fill="#ff9f1c" />
    </svg>
  );
}

/** Chim cánh cụt + câu chúc ở chân thanh bên, chỉ hiện ở Mùa đông khi thanh bên đang mở rộng và màn hình đủ cao. */
export function SideMascot() {
  const t = useThemeSettings();
  if (t.season !== 'winter') return null;
  return (
    <div className="mascot flex flex-col items-center gap-0.5 px-3 pb-1 pt-2 [@media(max-height:780px)]:hidden">
      <p className="relative rounded-xl bg-white px-2.5 py-2 text-center text-[0.72rem] leading-snug text-[#0e2742] shadow-[0_4px_14px_rgb(0_0_0/0.18)] after:absolute after:-bottom-1.5 after:left-1/2 after:size-3 after:-translate-x-1/2 after:rotate-45 after:bg-white">
        Mùa đông ấm áp, chốt thật nhiều tour nha cả nhà!
      </p>
      <Penguin className="h-[60px] w-[52px]" />
    </div>
  );
}

/**
 * Chim cánh cụt đi dạo dọc mép dưới thanh tiêu đề (Mùa đông), như bản thử đã duyệt. Thanh tiêu đề luôn hiện nên ai cũng thấy,
 * kể cả màn hình thấp hoặc thanh bên thu gọn. Chỉ trên laptop / máy tính (chủ dự án chốt 2026-12-01: điện thoại không cần). Không bắt chuột; tắt khi Giảm chuyển động.
 */
export function HeaderWalker() {
  const t = useThemeSettings();
  if (t.season !== 'winter' || giamChuyenDong(t)) return null;
  return (
    <div aria-hidden="true" className="walker-lane pointer-events-none absolute inset-x-0 -bottom-[15px] z-30 hidden h-[40px] overflow-hidden md:block">
      <div className="walker">
        <Penguin className="h-[40px] w-[35px]" />
      </div>
    </div>
  );
}
