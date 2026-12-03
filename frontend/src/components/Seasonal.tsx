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

/** Lá phong (khung 24x24, tâm 12,12) vẽ bằng canvas cho hiệu ứng lá rơi Mùa thu. */
const LA_PHONG = 'M12 2 L13.5 6.5 L17 5 L16 9 L21 9 L18 12 L20 15 L15 14.5 L14 19 L12.6 16 L12.6 22 L11.4 22 L11.4 16 L10 19 L9 14.5 L4 15 L6 12 L3 9 L8 9 L7 5 L10.5 6.5 Z';
/** Lá thường (hình thoi bầu, khung 24x24). */
const LA_THUONG = 'M12 2 C18 7 18 16 12 22 C6 16 6 7 12 2 Z';
// Màu lá dịu (bản đầu quá rực, chủ dự án báo chói 2026-12-01).
const MAU_LA = ['#c98a52', '#b5653a', '#d4a15e', '#9c5a33', '#b38a55', '#c47547'];
/** Hoa 5 cánh (khung 24x24) cho hiệu ứng Tết: hoa mai vàng, hoa đào hồng. */
const HOA_5_CANH = Array.from({ length: 5 }, (_, i) => {
  const g = (i * 72 * Math.PI) / 180;
  return `M${(12 + 6.2 * Math.sin(g) + 5).toFixed(2)} ${(12 - 6.2 * Math.cos(g)).toFixed(2)} a5 5 0 1 0 -10 0 a5 5 0 1 0 10 0Z`;
}).join(' ');
const MAU_MAI = ['#ffd23f', '#ffc72c', '#ffe08a'];
const MAU_DAO = ['#f7a8b8', '#f48fa6', '#ffc1cc'];

/**
 * Hiệu ứng rơi phủ cả trang: tuyết (Mùa đông), lá (Mùa thu) hoặc hoa mai, hoa đào (Tết). Nhẹ máy: vẽ 1x (không theo độ nét màn hình), 30 khung/giây,
 * tối đa 90 bông tuyết / 40 chiếc lá / 34 cánh hoa, không đổ bóng; dừng khi tab ẩn. Không bắt chuột nên không cản bấm.
 * Tắt được ở Cài đặt hiển thị (công tắc hiệu ứng rơi), tự tắt khi bật "Giảm chuyển động".
 */
export function SeasonFall() {
  const t = useThemeSettings();
  const loai = t.season === 'winter' ? 'tuyet' : t.season === 'autumn' ? 'la' : t.season === 'tet' ? 'hoa' : null;
  const bat = !!loai && t.snow && !giamChuyenDong(t);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!bat || !cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    type Hat = { x: number; y: number; r: number; vy: number; vx: number; pha: number; lac: number; a: number; goc: number; xoay: number; mau: string; phong: boolean };
    const tao = (dau: boolean): Hat =>
      loai === 'hoa'
        ? (() => {
            const mai = Math.random() < 0.55;
            const bang = mai ? MAU_MAI : MAU_DAO;
            return { x: Math.random() * w, y: dau ? Math.random() * h : -20, r: 6 + Math.random() * 5, vy: 0.55 + Math.random() * 0.7, vx: 0, pha: Math.random() * 6.28, lac: 0.5 + Math.random() * 0.9, a: 0.75 + Math.random() * 0.2, goc: Math.random() * 6.28, xoay: (Math.random() - 0.5) * 0.05, mau: bang[Math.floor(Math.random() * bang.length)], phong: mai };
          })()
        : loai === 'la'
        ? { x: Math.random() * w - (dau ? 0 : w * 0.3), y: dau ? Math.random() * h : -20, r: 7 + Math.random() * 6, vy: 0.6 + Math.random() * 0.7, vx: 0.25 + Math.random() * 0.45, pha: Math.random() * 6.28, lac: 0.6 + Math.random() * 0.8, a: 0.55 + Math.random() * 0.25, goc: Math.random() * 6.28, xoay: (Math.random() - 0.5) * 0.06, mau: MAU_LA[Math.floor(Math.random() * MAU_LA.length)], phong: Math.random() < 0.6 }
        : { x: Math.random() * w, y: dau ? Math.random() * h : -10, r: 0.8 + Math.random() * 2.4, vy: 0.35 + Math.random() * 0.8, vx: 0, pha: Math.random() * 6.28, lac: 0.3 + Math.random() * 0.8, a: 0.5 + Math.random() * 0.45, goc: 0, xoay: 0, mau: '', phong: false };
    let hat: Hat[] = [];
    // Máy yếu (ít nhân CPU / ít RAM): ít hạt hơn và vẽ 20 khung/giây thay vì 30.
    const nav = navigator as Navigator & { deviceMemory?: number };
    const mayYeu = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
    const doiCo = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w;
      cv.height = h;
      const he = mayYeu ? 0.6 : 1;
      const can = Math.round(he * (loai === 'la' ? Math.min(40, w / 36) : loai === 'hoa' ? Math.min(34, w / 44) : Math.min(90, w / 16)));
      if (hat.length !== can) hat = Array.from({ length: can }, () => tao(true));
    };
    doiCo();
    const toi = document.documentElement.dataset.theme === 'dark';
    const phong = new Path2D(LA_PHONG);
    const thuong = new Path2D(LA_THUONG);
    const hoa5 = new Path2D(HOA_5_CANH);
    const ve = () => {
      ctx.clearRect(0, 0, w, h);
      for (const b of hat) {
        b.y += b.vy;
        b.pha += loai === 'la' ? 0.03 : loai === 'hoa' ? 0.02 : 0.012;
        b.x += b.vx + Math.sin(b.pha) * b.lac * 0.4;
        if (b.y > h + 20 || b.x > w + 30) Object.assign(b, tao(false));
        if (loai === 'hoa') {
          // Cánh hoa rơi chậm, xoay và lắc nhẹ; nhuỵ cam (mai) hoặc đỏ sẫm (đào) ở giữa.
          b.goc += b.xoay;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.goc);
          ctx.scale((b.r / 12) * (0.7 + 0.3 * Math.abs(Math.cos(b.pha))), b.r / 12);
          ctx.translate(-12, -12);
          ctx.globalAlpha = b.a;
          ctx.fillStyle = b.mau;
          ctx.fill(hoa5);
          ctx.fillStyle = b.phong ? '#e8731a' : '#c2185b';
          ctx.beginPath();
          ctx.arc(12, 12, 2.6, 0, 6.283);
          ctx.fill();
          ctx.restore();
          continue;
        }
        if (loai === 'la') {
          // Lá rơi chéo, xoay và lật nhẹ (co chiều ngang theo sin) cho giống lá thật.
          b.goc += b.xoay;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.goc);
          ctx.scale((b.r / 12) * Math.max(0.25, Math.abs(Math.cos(b.pha))), b.r / 12);
          ctx.translate(-12, -12);
          ctx.globalAlpha = b.a;
          ctx.fillStyle = b.mau;
          ctx.fill(b.phong ? phong : thuong);
          ctx.restore();
          continue;
        }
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
      ctx.globalAlpha = 1;
    };
    let raf = 0;
    let truoc = 0;
    const khoang = mayYeu ? 50 : 33;
    const vong = (tg: number) => {
      if (tg - truoc >= khoang) {
        truoc = tg;
        ve();
      }
      raf = requestAnimationFrame(vong);
    };
    const chay = () => {
      if (!raf) raf = requestAnimationFrame(vong);
    };
    const dung = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    // Dừng hẳn khi cửa sổ mất tiêu điểm (đang dùng app khác) hoặc 60 giây không ai chạm vào trang
    // (mở trang cả ngày), tiếp tục ngay khi có thao tác. Khung hình cuối giữ nguyên trên màn hình.
    let nghi = 0;
    let lanCuoi = 0;
    const hoatDong = () => {
      const bay = Date.now();
      if (raf && bay - lanCuoi < 1000) return;
      lanCuoi = bay;
      window.clearTimeout(nghi);
      nghi = window.setTimeout(dung, 60000);
      if (document.hasFocus() && !document.hidden) chay();
    };
    const doiTab = () => (document.hidden ? dung() : hoatDong());
    const sk = ['mousemove', 'keydown', 'pointerdown', 'touchstart', 'wheel', 'focus'] as const;
    sk.forEach((s) => window.addEventListener(s, hoatDong, { passive: true }));
    window.addEventListener('blur', dung);
    document.addEventListener('visibilitychange', doiTab);
    hoatDong();
    window.addEventListener('resize', doiCo);
    return () => {
      dung();
      window.clearTimeout(nghi);
      sk.forEach((s) => window.removeEventListener(s, hoatDong));
      window.removeEventListener('blur', dung);
      document.removeEventListener('visibilitychange', doiTab);
      window.removeEventListener('resize', doiCo);
      ctx.clearRect(0, 0, w, h);
    };
  }, [bat, loai, t.mode]);

  if (!bat) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[35] h-full w-full" />;
}

const MAU_PHAO_SANG = ['#e0102e', '#ff7a00', '#f2a900', '#d81b60', '#c8102e'];
const MAU_PHAO_TOI = ['#ffd23f', '#ff5a6e', '#ffffff', '#ff9aa6', '#ffb347', '#ffe08a'];

/**
 * Pháo hoa Tết (2026-12-03): cứ 5-10 giây có một quả pháo bay lên rồi nổ ở chỗ ngẫu nhiên nửa trên màn hình (đôi khi hai quả liền).
 * Hai kiểu nổ: chùm tròn và "cúc" hai vòng. Nhẹ máy: một canvas riêng, 30 khung/giây, chỉ chạy vòng vẽ khi đang có pháo,
 * dừng khi tab ẩn. Dùng chung công tắc hiệu ứng rơi và tự tắt khi bật "Giảm chuyển động". Không bắt chuột.
 */
export function PhaoBong() {
  const t = useThemeSettings();
  const bat = t.season === 'tet' && t.snow && !giamChuyenDong(t);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!bat || !cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    const doiCo = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w;
      cv.height = h;
    };
    doiCo();
    const toi = document.documentElement.dataset.theme === 'dark';
    const bang = toi ? MAU_PHAO_TOI : MAU_PHAO_SANG;
    type Tia = { x: number; y: number; vx: number; vy: number; song: number; tuoi: number; mau: string; r: number };
    type Qua = { x: number; y: number; dich: number; vy: number; mau: string };
    let tia: Tia[] = [];
    let qua: Qua[] = [];
    let raf = 0;
    let truoc = 0;
    let hen = 0;

    const no = (x: number, y: number) => {
      const kieu = Math.random() < 0.5 ? 'tron' : 'cuc';
      const m1 = bang[Math.floor(Math.random() * bang.length)];
      const m2 = bang[Math.floor(Math.random() * bang.length)];
      const soTia = 46 + Math.floor(Math.random() * 20);
      for (let i = 0; i < soTia; i++) {
        const g = (i / soTia) * 6.283 + Math.random() * 0.1;
        const vong2 = kieu === 'cuc' && i % 2 === 1;
        const toc = (vong2 ? 1.6 : 3.1) + Math.random() * 0.5;
        tia.push({ x, y, vx: Math.cos(g) * toc, vy: Math.sin(g) * toc, song: 0, tuoi: 38 + Math.random() * 16, mau: vong2 ? m2 : m1, r: 1.6 + Math.random() * 1.1 });
      }
    };

    const phong = () => {
      const x = w * (0.12 + Math.random() * 0.76);
      qua.push({ x, y: h + 6, dich: h * (0.1 + Math.random() * 0.35), vy: -(h / 70), mau: bang[Math.floor(Math.random() * bang.length)] });
    };

    const lenLich = () => {
      hen = window.setTimeout(() => {
        if (!document.hidden && document.hasFocus()) {
          phong();
          if (Math.random() < 0.3) window.setTimeout(phong, 450);
          if (!raf) raf = requestAnimationFrame(vong);
        }
        lenLich();
      }, 5000 + Math.random() * 5000);
    };

    const ve = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = toi ? 'lighter' : 'source-over';
      for (const q of qua) {
        q.y += q.vy;
        q.vy *= 0.985;
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = q.mau;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(q.x, q.y + 14);
        ctx.stroke();
        if (q.y <= q.dich || Math.abs(q.vy) < 1.2) {
          no(q.x, q.y);
          q.y = -9999;
        }
      }
      qua = qua.filter((q) => q.y > -9000);
      for (const p of tia) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.965;
        p.vy = p.vy * 0.965 + 0.045;
        p.song++;
        const k = 1 - p.song / p.tuoi;
        if (k <= 0) continue;
        ctx.globalAlpha = Math.min(1, k * 1.4);
        ctx.fillStyle = p.mau;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.5 + k * 0.6), 0, 6.283);
        ctx.fill();
      }
      tia = tia.filter((p) => p.song < p.tuoi);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    const vong = (tg: number) => {
      if (tg - truoc >= 33) {
        truoc = tg;
        ve();
      }
      if (qua.length || tia.length) raf = requestAnimationFrame(vong);
      else {
        raf = 0;
        ctx.clearRect(0, 0, w, h);
      }
    };

    // Lần đầu nổ sớm một chút để người dùng thấy hiệu ứng.
    const dau = window.setTimeout(() => {
      phong();
      if (!raf) raf = requestAnimationFrame(vong);
    }, 1500);
    lenLich();
    window.addEventListener('resize', doiCo);
    return () => {
      window.clearTimeout(dau);
      window.clearTimeout(hen);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', doiCo);
      ctx.clearRect(0, 0, w, h);
    };
  }, [bat, t.mode]);

  if (!bat) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[34] h-full w-full" />;
}

/**
 * Hiệu ứng định kỳ cho Mùa đông và Mùa thu (2026-12-03), cứ 5-10 giây một lần ở chỗ ngẫu nhiên, cùng cách làm nhẹ với `PhaoBong`:
 * Mùa thu là cơn gió cuốn đàn lá lướt ngang màn hình; Mùa đông là vì sao băng lướt chéo, để lại vệt lấp lánh.
 * Một canvas riêng, 30 khung/giây, chỉ chạy vòng vẽ khi đang có hiệu ứng, dừng khi tab ẩn hoặc cửa sổ mất tiêu điểm.
 * Dùng chung công tắc hiệu ứng rơi, tự tắt khi bật "Giảm chuyển động". Không bắt chuột.
 */
const MAU_GIO_SANG = ['#c2561f', '#d98324', '#a63d1a', '#d9a21f', '#8a4b24'];
const MAU_GIO_TOI = ['#ffb35c', '#ff8a3d', '#ffd27a', '#e8743a', '#f2a65a'];

export function DotGio() {
  const t = useThemeSettings();
  const loai = t.season === 'autumn' ? 'gio' : t.season === 'winter' ? 'sao' : null;
  const bat = !!loai && t.snow && !giamChuyenDong(t);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!bat || !cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    const doiCo = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w;
      cv.height = h;
    };
    doiCo();
    const toi = document.documentElement.dataset.theme === 'dark';
    const la = new Path2D(LA_THUONG);
    const phong = new Path2D(LA_PHONG);
    type La = { x: number; y0: number; vx: number; tre: number; tuoi: number; amp: number; tan: number; pha: number; r: number; goc: number; xoay: number; mau: string; hinh: Path2D };
    type Diem = { x: number; y: number };
    type Sao = { x: number; y: number; vx: number; vy: number; duoi: Diem[]; song: number };
    type Lap = { x: number; y: number; song: number; tuoi: number; r: number };
    let dan: La[] = [];
    let sao: Sao[] = [];
    let lap: Lap[] = [];
    let raf = 0;
    let truoc = 0;
    let hen = 0;

    const thoiGio = () => {
      // Cơn gió thổi từ một mép sang mép đối diện, lá bồng bềnh theo đường lượn sóng.
      const huong = Math.random() < 0.5 ? 1 : -1;
      const y0 = h * (0.15 + Math.random() * 0.5);
      const bang = toi ? MAU_GIO_TOI : MAU_GIO_SANG;
      const n = 14 + Math.floor(Math.random() * 6);
      for (let i = 0; i < n; i++) {
        dan.push({
          x: huong > 0 ? -30 : w + 30,
          y0: y0 + (Math.random() - 0.5) * 120,
          vx: huong * (6 + Math.random() * 3.5),
          tre: Math.floor(Math.random() * 34),
          tuoi: 0,
          amp: 18 + Math.random() * 34,
          tan: 0.04 + Math.random() * 0.04,
          pha: Math.random() * 6.28,
          r: 7 + Math.random() * 5,
          goc: Math.random() * 6.28,
          xoay: (Math.random() - 0.5) * 0.22,
          mau: bang[Math.floor(Math.random() * bang.length)],
          hinh: Math.random() < 0.55 ? phong : la,
        });
      }
    };

    const baoSao = () => {
      const huong = Math.random() < 0.5 ? 1 : -1;
      const x = huong > 0 ? w * (0.05 + Math.random() * 0.45) : w * (0.5 + Math.random() * 0.45);
      sao.push({ x, y: h * (0.04 + Math.random() * 0.22), vx: huong * (13 + Math.random() * 4), vy: 6 + Math.random() * 2.5, duoi: [], song: 0 });
    };

    const kichHoat = () => {
      if (loai === 'gio') thoiGio();
      else {
        baoSao();
        if (Math.random() < 0.3) window.setTimeout(baoSao, 600);
      }
      if (!raf) raf = requestAnimationFrame(vong);
    };

    const lenLich = () => {
      hen = window.setTimeout(() => {
        if (!document.hidden && document.hasFocus()) kichHoat();
        lenLich();
      }, 5000 + Math.random() * 5000);
    };

    const ve = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = toi ? 'lighter' : 'source-over';
      for (const l of dan) {
        if (l.tre > 0) {
          l.tre--;
          continue;
        }
        l.tuoi++;
        l.x += l.vx;
        l.goc += l.xoay;
        const y = l.y0 + Math.sin(l.tuoi * l.tan + l.pha) * l.amp + l.tuoi * 0.35;
        ctx.save();
        ctx.translate(l.x, y);
        ctx.rotate(l.goc);
        ctx.scale((l.r / 12) * Math.max(0.3, Math.abs(Math.cos(l.tuoi * 0.13 + l.pha))), l.r / 12);
        ctx.translate(-12, -12);
        ctx.globalAlpha = 0.88;
        ctx.fillStyle = l.mau;
        ctx.fill(l.hinh);
        ctx.restore();
      }
      dan = dan.filter((l) => l.x > -60 && l.x < w + 60);

      const mau = toi ? '255,255,255' : '58,127,196';
      for (const s of sao) {
        s.song++;
        s.x += s.vx;
        s.y += s.vy;
        s.duoi.push({ x: s.x, y: s.y });
        if (s.duoi.length > 16) s.duoi.shift();
        if (Math.random() < 0.55) lap.push({ x: s.x + (Math.random() - 0.5) * 8, y: s.y + (Math.random() - 0.5) * 8, song: 0, tuoi: 22 + Math.random() * 14, r: 1.8 + Math.random() * 2.2 });
        for (let i = 1; i < s.duoi.length; i++) {
          ctx.globalAlpha = (i / s.duoi.length) * 0.85;
          ctx.strokeStyle = `rgb(${mau})`;
          ctx.lineWidth = 0.6 + (i / s.duoi.length) * 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s.duoi[i - 1].x, s.duoi[i - 1].y);
          ctx.lineTo(s.duoi[i].x, s.duoi[i].y);
          ctx.stroke();
        }
      }
      sao = sao.filter((s) => s.x > -40 && s.x < w + 40 && s.y < h + 40);
      for (const p of lap) {
        p.song++;
        const k = 1 - p.song / p.tuoi;
        if (k <= 0) continue;
        // Chớp sáng hình sao 4 cánh, nhỏ dần rồi tắt.
        const c = p.r * (0.4 + k);
        ctx.globalAlpha = Math.min(1, k * 1.3);
        ctx.strokeStyle = `rgb(${mau})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x - c * 2, p.y);
        ctx.lineTo(p.x + c * 2, p.y);
        ctx.moveTo(p.x, p.y - c * 2);
        ctx.lineTo(p.x, p.y + c * 2);
        ctx.stroke();
      }
      lap = lap.filter((p) => p.song < p.tuoi);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    const vong = (tg: number) => {
      if (tg - truoc >= 33) {
        truoc = tg;
        ve();
      }
      if (dan.length || sao.length || lap.length) raf = requestAnimationFrame(vong);
      else {
        raf = 0;
        ctx.clearRect(0, 0, w, h);
      }
    };

    // Lần đầu xuất hiện sớm một chút để người dùng thấy hiệu ứng.
    const dau = window.setTimeout(kichHoat, 1500);
    lenLich();
    window.addEventListener('resize', doiCo);
    return () => {
      window.clearTimeout(dau);
      window.clearTimeout(hen);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', doiCo);
      ctx.clearRect(0, 0, w, h);
    };
  }, [bat, loai, t.mode]);

  if (!bat) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[34] h-full w-full" />;
}

/** Chim cánh cụt BenThanh (Mùa đông): đội mũ len xanh, quàng khăn đỏ thương hiệu. */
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
      <g className="chan chan-a"><ellipse cx="31" cy="86" rx="7" ry="3" fill="#ff9f1c" /></g>
      <g className="chan chan-b"><ellipse cx="49" cy="86" rx="7" ry="3" fill="#ff9f1c" /></g>
    </svg>
  );
}

/** Sóc BenThanh (Mùa thu): đuôi xù cuộn, quàng khăn đỏ thương hiệu, ôm hạt dẻ. Quay mặt sang phải (hướng đi dạo). */
export function Squirrel({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 92" className={className} role="img" aria-label="Chú sóc quàng khăn đỏ, ôm hạt dẻ">
      <ellipse cx="44" cy="88" rx="22" ry="3.5" fill="#3a2214" opacity=".2" />
      {/* Đuôi xù cuộn sau lưng */}
      <path d="M38 80C14 82 2 60 8 40C13 23 30 15 40 24C47 31 44 44 35 45C28 46 26 38 31 36" fill="none" stroke="#a8714c" strokeWidth="15" strokeLinecap="round" />
      <path d="M38 80C14 82 2 60 8 40C13 23 30 15 40 24" fill="none" stroke="#d9a273" strokeWidth="7" strokeLinecap="round" opacity=".7" />
      {/* Thân, bụng */}
      <ellipse cx="48" cy="64" rx="15" ry="19" fill="#c98a5a" />
      <ellipse cx="52" cy="68" rx="8.5" ry="12.5" fill="#f5e3cc" />
      {/* Đầu, tai */}
      <path d="M48 27 L49 14 L57 25Z" fill="#a8714c" />
      <path d="M50 24 L51 18 L55 24Z" fill="#ecc6a8" />
      <circle cx="55" cy="38" r="14" fill="#c98a5a" />
      <ellipse cx="64" cy="42" rx="7.5" ry="5.8" fill="#f5e3cc" />
      <circle cx="70.5" cy="40.5" r="2.1" fill="#3a2214" />
      <circle cx="59" cy="35" r="2.7" fill="#2a1a10" />
      <circle cx="60" cy="34" r=".9" fill="#fff" />
      <circle cx="60" cy="45" r="2.5" fill="#ffb3a0" opacity=".75" />
      {/* Khăn đỏ BenThanh */}
      <path d="M42 49C48 54 60 54 65 48L66 54C60 60 47 60 41 55Z" fill="#d0021b" />
      <path d="M44 55l-4 12 5 1 3-11z" fill="#b30118" />
      {/* Hạt dẻ ôm trước ngực */}
      <ellipse cx="66" cy="63" rx="4.3" ry="5.2" fill="#c49a62" />
      <path d="M61 60.5C61 57 71 57 71 60.5C71 62 61 62 61 60.5Z" fill="#6e4a30" />
      <ellipse cx="62" cy="64" rx="3.2" ry="2.6" fill="#a8714c" />
      {/* Chân */}
      <g className="chan chan-a"><ellipse cx="42" cy="84" rx="6.5" ry="3" fill="#a8714c" /></g>
      <g className="chan chan-b"><ellipse cx="56" cy="84" rx="6.5" ry="3" fill="#a8714c" /></g>
    </svg>
  );
}

/**
 * Dê Xuân (Tết Đinh Mùi 2027): lông kem, sừng vàng cuộn, cài hoa mai, quàng khăn đỏ, ôm bao lì xì đỏ viền vàng.
 * Quay mặt về phía trước; chân bước như các linh vật khác.
 */
export function DeXuan({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 92" className={className} role="img" aria-label="Chú dê xuân quàng khăn đỏ, ôm bao lì xì">
      <ellipse cx="40" cy="88" rx="22" ry="3.5" fill="#3a0f10" opacity=".18" />
      <ellipse cx="40" cy="63" rx="21" ry="23" fill="#fff4e2" />
      <g className="chan chan-a"><rect x="27" y="76" width="8" height="8" rx="3" fill="#fff4e2" /><ellipse cx="31" cy="85" rx="6" ry="3" fill="#5b3a29" /></g>
      <g className="chan chan-b"><rect x="45" y="76" width="8" height="8" rx="3" fill="#fff4e2" /><ellipse cx="49" cy="85" rx="6" ry="3" fill="#5b3a29" /></g>
      <path d="M31 22C25 12 29 5 36 9" fill="none" stroke="#e8b13a" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M49 22C55 12 51 5 44 9" fill="none" stroke="#e8b13a" strokeWidth="4.2" strokeLinecap="round" />
      <ellipse cx="21" cy="33" rx="9.5" ry="4.6" transform="rotate(24 21 33)" fill="#fff4e2" />
      <ellipse cx="21" cy="33" rx="6" ry="2.6" transform="rotate(24 21 33)" fill="#f7b7b0" />
      <ellipse cx="59" cy="33" rx="9.5" ry="4.6" transform="rotate(-24 59 33)" fill="#fff4e2" />
      <ellipse cx="59" cy="33" rx="6" ry="2.6" transform="rotate(-24 59 33)" fill="#f7b7b0" />
      <circle cx="40" cy="35" r="16.5" fill="#fff4e2" />
      <g fill="#ffd23f">
        <circle cx="56" cy="19.4" r="2.3" /><circle cx="58.47" cy="21.2" r="2.3" /><circle cx="57.53" cy="24.1" r="2.3" /><circle cx="54.47" cy="24.1" r="2.3" /><circle cx="53.53" cy="21.2" r="2.3" />
      </g>
      <circle cx="56" cy="22" r="1.2" fill="#e8731a" />
      <circle cx="34" cy="33" r="2.8" fill="#2b1a14" /><circle cx="46" cy="33" r="2.8" fill="#2b1a14" />
      <circle cx="35" cy="32" r="1" fill="#fff" /><circle cx="47" cy="32" r="1" fill="#fff" />
      <circle cx="28.5" cy="40" r="2.6" fill="#ffb3b0" opacity=".8" /><circle cx="51.5" cy="40" r="2.6" fill="#ffb3b0" opacity=".8" />
      <ellipse cx="40" cy="42" rx="8" ry="6" fill="#ffe3c4" />
      <ellipse cx="40" cy="39.5" rx="2.3" ry="1.5" fill="#8a4b3a" />
      <path d="M36.5 44c1.8 2 5.2 2 7 0" fill="none" stroke="#8a4b3a" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M37 48Q40 57 43 48Z" fill="#f1d3ae" />
      <path d="M24 52C32 58 48 58 56 52L57 58C48 64 32 64 23 58Z" fill="#d0021b" />
      <path d="M50 58l6 12-5 1-4-11z" fill="#a3011a" />
      <circle cx="30" cy="57" r="1.1" fill="#f5c542" /><circle cx="40" cy="60" r="1.1" fill="#f5c542" /><circle cx="48" cy="57" r="1.1" fill="#f5c542" />
      <rect x="55" y="62" width="14" height="19" rx="2" fill="#d7263d" stroke="#f5c542" strokeWidth="1.2" />
      <circle cx="62" cy="71" r="3.2" fill="#f5c542" /><path d="M60.4 71h3.2M62 69.4v3.2" stroke="#c98a10" strokeWidth=".9" />
      <ellipse cx="55" cy="72" rx="3.6" ry="3.2" fill="#fff4e2" />
    </svg>
  );
}

const MAU_CANH = ['#e8242c', '#f7a21b', '#fcc419', '#8dc63f', '#2e9e48', '#1f4fa0', '#6b3fa0', '#d6218f'];

/**
 * Linh vật mặc định "Bông Hoa Du Lịch": thân là 8 cánh hoa đúng màu logo BenThanh Tourist (đỏ, cam, vàng, xanh lá, xanh dương, tím, hồng),
 * giữa là khuôn mặt cười, một tay vẫy lá cờ nhỏ. Cánh hoa xoay chậm, mặt đứng yên.
 */
export function HoaLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 92" className={className} role="img" aria-label="Linh vật bông hoa nhiều màu của BenThanh Tourist">
      <ellipse cx="40" cy="88" rx="20" ry="3.2" fill="#000" opacity=".14" />
      <g className="chan chan-a">
        <path d="M34 66v15" stroke="#1f4fa0" strokeWidth="3.4" strokeLinecap="round" />
        <ellipse cx="32.5" cy="84" rx="6" ry="3.2" fill="#f7a21b" />
      </g>
      <g className="chan chan-b">
        <path d="M46 66v15" stroke="#1f4fa0" strokeWidth="3.4" strokeLinecap="round" />
        <ellipse cx="47.5" cy="84" rx="6" ry="3.2" fill="#f7a21b" />
      </g>
      <g className="hoa-canh" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
        {MAU_CANH.map((m, i) => (
          <path key={m} transform={`translate(40 38) rotate(${i * 45})`} d="M0 0C-11-7-12-24 0-31 12-24 11-7 0 0Z" fill={m} stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
        ))}
      </g>
      <circle cx="40" cy="38" r="14.5" fill="#fff" />
      <circle cx="34.5" cy="36" r="2" fill="#2b2b36" />
      <circle cx="45.5" cy="36" r="2" fill="#2b2b36" />
      <circle cx="35.1" cy="35.3" r=".7" fill="#fff" />
      <circle cx="46.1" cy="35.3" r=".7" fill="#fff" />
      <path d="M35 42c2.6 3.6 7.4 3.6 10 0" fill="none" stroke="#2b2b36" strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="30.5" cy="41" rx="2.6" ry="1.7" fill="#ff8aa8" opacity=".55" />
      <ellipse cx="49.5" cy="41" rx="2.6" ry="1.7" fill="#ff8aa8" opacity=".55" />
      <path d="M68 50c4-2 5-6 5-10" fill="none" stroke="#1f4fa0" strokeWidth="3" strokeLinecap="round" />
      <path d="M73 40V25" stroke="#1f4fa0" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M73 25l6.5 2.6L73 30.2z" fill="#e8242c" />
    </svg>
  );
}

const MASCOT = {
  default: { Hinh: HoaLogo, chu: 'Chào cả nhà, chốt thật nhiều tour nha!' },
  winter: { Hinh: Penguin, chu: 'Mùa đông ấm áp, chốt thật nhiều tour nha cả nhà!' },
  autumn: { Hinh: Squirrel, chu: 'Mùa thu dịu dàng, chốt tour rộn ràng nha cả nhà!' },
  tet: { Hinh: DeXuan, chu: 'Xuân sang vạn sự như ý, chốt tour rộn ràng nha cả nhà!' },
} as const;

/** Linh vật + câu chúc ở chân thanh bên theo mùa, chỉ hiện khi thanh bên đang mở rộng và màn hình đủ cao. */
export function SideMascot() {
  const t = useThemeSettings();
  const { Hinh, chu } = MASCOT[t.season];
  return (
    <div className="mascot flex shrink-0 flex-col items-center gap-0.5 px-3 pb-[7px] pt-2">
      <p className={`mascot-chu relative rounded-xl px-2.5 py-2 text-center text-[0.72rem] leading-snug ${t.season === 'default' ? 'text-ink' : 'text-[#2e1a0e]'} shadow-[0_4px_14px_rgb(0_0_0/0.18)] after:absolute after:-bottom-1.5 after:left-1/2 after:size-3 after:-translate-x-1/2 after:rotate-45 after:bg-white ${t.season === 'default' ? 'border border-line bg-fill after:border-b after:border-r after:border-line after:!bg-fill' : 'bg-white'}`}>
        {chu}
      </p>
      <Hinh className="h-[60px] w-[52px]" />
    </div>
  );
}

/**
 * Bờ tuyết (Mùa đông), đống lá (Mùa thu) hoặc thảm hoa mai (Tết) dưới đáy màn hình + linh vật đi dạo trên đó, giống bản thử đã duyệt.
 * Chỉ trên laptop / máy tính (điện thoại không cần). Dải dưới mỏng để không che ô nhập tin; không bắt chuột nên vẫn bấm xuyên qua được.
 * Tắt khi Giảm chuyển động.
 */
export function BottomWalker() {
  const t = useThemeSettings();
  if (giamChuyenDong(t)) return null;
  const mua = t.season !== 'default';
  const thu = t.season === 'autumn';
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 z-[36] hidden h-[48px] md:block">
      {mua && (
        <svg className="bo-tuyet absolute inset-x-0 bottom-0 h-[14px] w-full" viewBox="0 0 1200 34" preserveAspectRatio="none">
          <path d="M0 22 C80 6 150 30 240 16 S400 4 480 18 620 30 720 14 880 4 960 18 1120 30 1200 12 V34 H0Z" className="bo-tuyet-1" />
          <path d="M0 28 C120 18 220 34 340 24 S560 16 680 26 900 34 1020 24 1160 18 1200 24 V34 H0Z" className="bo-tuyet-2" />
        </svg>
      )}
      <div className={`walker-lane absolute inset-x-0 h-[42px] overflow-hidden ${mua ? 'bottom-[6px]' : 'bottom-[2px]'}`}>
        <div className={`walker ${thu ? 'walker-soc' : ''}`}>
          {!mua ? <HoaLogo className="h-[40px] w-[35px]" /> : thu ? <Squirrel className="h-[40px] w-[35px]" /> : t.season === 'tet' ? <DeXuan className="h-[40px] w-[35px]" /> : <Penguin className="h-[40px] w-[35px]" />}
        </div>
      </div>
    </div>
  );
}
