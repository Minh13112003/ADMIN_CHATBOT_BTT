import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import { fetcher, loiCua } from '@/lib/api';
import { ManDieuKhoan, ManGioiThieu, ManHoiDap } from './mobile/ManHinhThongTin';
import { NutLui } from './mobile/NutLui';
import { NOI_DUNG_GOC, type MobileContent } from './mobile/noi-dung';
import { imageUrl, ngayVN, thoiLuong, vnd, type Appearance, type ManualTour, type PreviewTour, type PreviewTourDetail, type Tile } from './mobile/types';

/**
 * Khung iPhone xem trước app Mobile ngay trong trang quản trị. Dùng cấu hình đang sửa (chưa cần xuất bản)
 * và tour thật từ website qua backend (chỉ đọc). Bấm được mọi nơi như trên điện thoại, trừ những việc
 * ghi dữ liệu hoặc liên hệ thật: đặt tour, chatbot, gọi / nhắn nhân viên, đăng nhập, yêu thích.
 */

type ManThongTin = { kind: 'terms'; tab?: 'terms' | 'privacy' } | { kind: 'about' } | { kind: 'faq' } | { kind: 'profile' };
export type PreviewFocus = { kind: 'home' } | { kind: 'category'; index: number } | { kind: 'banner'; index: number } | { kind: 'tour'; key: string } | ManThongTin;

type Group = 'categories' | 'banners';
type Screen = { kind: 'category'; group: Group; index: number } | { kind: 'tour'; key: string; name?: string } | { kind: 'list'; title: string; src: 'hot' | 'upcoming' } | { kind: 'terms'; tab?: 'terms' | 'privacy' } | { kind: 'about' } | { kind: 'faq' };
type Tab = 'home' | 'search' | 'history' | 'notifications' | 'profile';

const W = 390;
const H = 844;
const BEZEL = 12;
const glyph = (code: number) => <span aria-hidden="true" className="mobile-ionicon">{String.fromCodePoint(code)}</span>;
const asset = (name: string) => '/mobile-preview/' + name;

function Svg({ children, size = 22, className = '' }: { children: ReactNode; size?: number; className?: string }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>{children}</svg>;
}
const IcHeart = () => <Svg><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" /></Svg>;
const IcShare = () => <Svg><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13" /></Svg>;
const IcCal = ({ size = 16 }: { size?: number }) => <Svg size={size}><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></Svg>;
const IcPin = () => <Svg size={16}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></Svg>;
const IcChevron = ({ open }: { open: boolean }) => <Svg size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></Svg>;

type Pal = ReturnType<typeof palette>;
function palette(dark: boolean) {
  return {
    dark,
    bg: dark ? 'bg-[#111318] text-slate-100' : 'bg-[#f1f5f9] text-[#1A1A2E]',
    card: dark ? 'bg-[#1e222b] border-[#334155]/60' : 'bg-white border-[#D0021B]/10',
    field: dark ? 'bg-[#252A35] border-slate-700' : 'bg-slate-50 border-slate-200',
    muted: dark ? 'text-slate-400' : 'text-slate-500',
    line: dark ? 'border-slate-700' : 'border-slate-200',
    accent: dark ? 'text-[#F87171]' : 'text-[#D0021B]',
  };
}

/** Thu phóng khung 390×844 cho vừa chỗ trống, giữ đúng tỷ lệ. */
function useScale(maxHeight?: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.7);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tinh = () => {
      const w = el.clientWidth / (W + BEZEL * 2);
      const h = (maxHeight ?? window.innerHeight - 170) / (H + BEZEL * 2);
      setScale(Math.max(0.45, Math.min(1, w, h)));
    };
    tinh();
    const ro = new ResizeObserver(tinh);
    ro.observe(el);
    window.addEventListener('resize', tinh);
    return () => { ro.disconnect(); window.removeEventListener('resize', tinh); };
  }, [maxHeight]);
  return [ref, scale] as const;
}

/**
 * Chuột kéo để cuộn như vuốt trên điện thoại: kéo ngang cuộn băng chuyền gần nhất,
 * kéo dọc cuộn màn hình, thả tay còn trôi theo đà; dải có điểm dừng (ảnh, banner) dừng đúng ô.
 * Cảm ứng thật đã cuộn sẵn nên chỉ xử lý chuột. Kéo xong thì không tính là bấm.
 */
function useDragScroll(ref: RefObject<HTMLDivElement | null>, scale: number) {
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let huyDa = () => {};
    const timCuon = (start: Element, axis: 'x' | 'y'): HTMLElement | null => {
      for (let n: HTMLElement | null = start as HTMLElement; n; n = n.parentElement) {
        const s = getComputedStyle(n);
        const ov = axis === 'x' ? s.overflowX : s.overflowY;
        const du = axis === 'x' ? n.scrollWidth - n.clientWidth : n.scrollHeight - n.clientHeight;
        if ((ov === 'auto' || ov === 'scroll') && du > 1) return n;
        if (n === root) break;
      }
      return null;
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      const target = e.target as Element;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      huyDa();
      const x0 = e.clientX;
      const y0 = e.clientY;
      let lastX = x0, lastY = y0, lastT = e.timeStamp, v = 0;
      let axis: 'x' | 'y' | null = null;
      let el: HTMLElement | null = null;
      let snap = '';
      const move = (ev: PointerEvent) => {
        if (!axis) {
          const dx = ev.clientX - x0, dy = ev.clientY - y0;
          if (Math.hypot(dx, dy) < 6) return;
          axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
          el = timCuon(target, axis);
          if (el) {
            snap = getComputedStyle(el).scrollSnapType;
            el.style.scrollSnapType = 'none';
            el.style.scrollBehavior = 'auto';
            root.style.cursor = 'grabbing';
          }
          lastX = ev.clientX; lastY = ev.clientY; lastT = ev.timeStamp;
          return;
        }
        if (!el) return;
        ev.preventDefault();
        const k = scaleRef.current || 1;
        const d = (axis === 'x' ? ev.clientX - lastX : ev.clientY - lastY) / k;
        if (axis === 'x') el.scrollLeft -= d; else el.scrollTop -= d;
        const dt = Math.max(1, ev.timeStamp - lastT);
        v = 0.7 * (d / dt) + 0.3 * v;
        lastX = ev.clientX; lastY = ev.clientY; lastT = ev.timeStamp;
      };
      const up = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!axis) return;
        // Đã kéo: chặn cú bấm đi kèm lúc thả chuột.
        const chan = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); };
        window.addEventListener('click', chan, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', chan, { capture: true }), 0);
        const box = el;
        if (!box) return;
        root.style.cursor = '';
        if (ev.timeStamp - lastT > 80) v = 0; // dừng tay rồi mới thả thì không trôi
        const pos = axis === 'x' ? box.scrollLeft : box.scrollTop;
        if (snap && snap !== 'none') {
          box.style.scrollSnapType = '';
          box.style.scrollBehavior = '';
          const den = pos - v * 220;
          box.scrollTo(axis === 'x' ? { left: den, behavior: 'smooth' } : { top: den, behavior: 'smooth' });
          return;
        }
        box.style.scrollSnapType = '';
        box.style.scrollBehavior = '';
        let raf = 0;
        let vv = v;
        let t0 = performance.now();
        const ax = axis;
        const troi = (now: number) => {
          const dt = Math.min(32, now - t0);
          t0 = now;
          vv *= Math.pow(0.95, dt / 16);
          if (Math.abs(vv) < 0.02) return;
          if (ax === 'x') box.scrollLeft -= vv * dt; else box.scrollTop -= vv * dt;
          raf = requestAnimationFrame(troi);
        };
        raf = requestAnimationFrame(troi);
        huyDa = () => cancelAnimationFrame(raf);
      };
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    };
    const keoAnh = (e: DragEvent) => e.preventDefault();
    const lan = () => huyDa();
    root.addEventListener('pointerdown', down);
    root.addEventListener('dragstart', keoAnh);
    root.addEventListener('wheel', lan, { passive: true });
    return () => {
      huyDa();
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('dragstart', keoAnh);
      root.removeEventListener('wheel', lan);
    };
  }, [ref]);
}

function Img({ src, className, alt = '' }: { src?: string; className: string; alt?: string }) {
  const [hong, setHong] = useState(false);
  if (!src || hong) return <div className={`${className} grid place-items-center bg-slate-300/40 text-xs text-slate-500`}>Ảnh tour</div>;
  return <img src={src} alt={alt} className={className} loading="lazy" onError={() => setHong(true)} />;
}

/** Nút pill đỏ của app (components/ui/PrimaryButton.tsx): viết hoa, có lớp bóng trắng ở nửa trên. */
function NutPill({ dark, children, className = '' }: { dark: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={`relative grid h-11 shrink-0 place-items-center overflow-hidden rounded-full border border-white/40 px-4 text-[16px] font-bold uppercase text-white ${dark ? 'bg-[#374151]' : 'bg-[#D0021B]'} ${className}`}>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[.28] to-white/[.04]" />
      <span className="relative">{children}</span>
    </span>
  );
}

/** Website hay ghi nơi đi là "Việt Nam": không có ích cho khách nên app ẩn. */
const noiKhoiHanh = (s?: string) => (/^\s*(việt nam)?\s*$/i.test(s ?? '') ? '' : s);
const VANG = 'font-bold text-[#FFD25E]';
/** Mẫu "Điện ảnh" của app (components/tour/TourCard.tsx, 2026-12-29): ảnh phủ cả thẻ, phía dưới tối dần. */
function TourCard({ t, p, open, width }: { t: PreviewTour; p: Pal; open: () => void; width?: number }) {
  const region = t.image.includes('/nuoc-ngoai/') ? 'Nước ngoài' : t.image.includes('/trong-nuoc/') ? 'Trong nước' : '';
  const noiDi = noiKhoiHanh(t.departurePlace);
  return (
    <button type="button" onClick={open} style={width ? { width } : undefined} className={`relative flex min-h-[300px] shrink-0 flex-col justify-end overflow-hidden rounded-[20px] bg-[#0D121E] text-left text-[16px] leading-6 text-white shadow-md ${width ? 'snap-center' : 'w-full'}`}>
      <span className="absolute inset-0"><Img src={t.image} className="size-full object-cover" /></span>
      <span aria-hidden="true" className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(13,18,30,0) 20%, rgba(13,18,30,.62) 50%, rgba(13,18,30,.92) 100%)' }} />
      <span className="absolute inset-x-3.5 top-3.5 flex items-center justify-between gap-2 font-semibold leading-[22px]">
        {region ? <span className={`rounded-full px-[11px] py-[3px] ${p.dark ? 'bg-slate-900/90 text-slate-100' : 'bg-white/[.92] text-[#B30118]'}`}>{region}</span> : <span />}
        {thoiLuong(t) && <span className="truncate rounded-full bg-[#0D121E]/60 px-[11px] py-[3px]">{thoiLuong(t)}</span>}
      </span>
      <span className="relative block w-full px-4 pb-4 pt-14">
        <strong className={`line-clamp-2 text-[18px] leading-[26px] ${VANG}`} style={{ textShadow: '0 1px 6px rgba(13,18,30,.75)' }}>{t.name}</strong>
        {noiDi && <span className="block truncate">Khởi hành từ <b className={VANG}>{noiDi}</b></span>}
        <span className="flex flex-wrap justify-between gap-x-2">
          {t.departureDate ? <span>Đi <b className={VANG}>{ngayVN(t.departureDate)}</b></span> : <span>Chưa có lịch</span>}
          {t.returnDate && <span>Về <b className={VANG}>{ngayVN(t.returnDate)}</b></span>}
        </span>
        <span className="mt-2.5 flex items-center justify-between gap-2.5 border-t border-white/25 pt-2.5">
          <span className="min-w-0">
            {t.price != null && <span className="block leading-5">Giá từ</span>}
            <b className={`block truncate text-[19px] leading-[26px] ${VANG}`}>{vnd(t.price)}</b>
          </span>
          <NutPill dark={p.dark}>Xem chi tiết</NutPill>
        </span>
      </span>
    </button>
  );
}

/** Tour admin tự thêm: có mã website thì app tải chi tiết và hiện thẻ như tour thường, không thì thẻ chữ. */
function TourTuThem({ t, p, open }: { t: ManualTour; p: Pal; open: () => void }) {
  const { data, error } = useSWR<PreviewTourDetail>(t.tourKey ? `/mobile-appearance/preview/tour/${encodeURIComponent(t.tourKey)}` : null, fetcher, { shouldRetryOnError: false, revalidateOnFocus: false });
  if (!t.tourKey || error) return <ManualCard t={t} p={p} open={open} />;
  if (!data) return <div role="status" aria-label={`Đang tải tour ${t.name}`} className={`h-[300px] w-full shrink-0 animate-pulse rounded-[20px] ${p.dark ? 'bg-slate-700' : 'bg-slate-300'}`} />;
  const dot = data.departures[0];
  return <TourCard t={{ ...data, departureDate: data.departureDate ?? dot?.departureDate ?? null, returnDate: data.returnDate ?? dot?.returnDate ?? null }} p={p} open={open} />;
}

const DUNG = 370;
/** Băng chuyền Tour hot: mỗi lần một thẻ, tự chạy 5 giây, dừng khi rê chuột hoặc máy bật giảm chuyển động. */
function BangChuyen({ tours, p, open }: { tours: PreviewTour[]; p: Pal; open: (t: PreviewTour) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const dung = useRef(false);
  const [vt, setVt] = useState(0);
  useEffect(() => {
    if (tours.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const h = setInterval(() => {
      const el = ref.current;
      if (!el || dung.current) return;
      const sau = (Math.round(el.scrollLeft / DUNG) + 1) % tours.length;
      el.scrollTo({ left: sau * DUNG, behavior: 'smooth' });
    }, 5000);
    return () => clearInterval(h);
  }, [tours.length]);
  return (
    <div onPointerEnter={() => { dung.current = true; }} onPointerLeave={() => { dung.current = false; }}>
      <div ref={ref} onScroll={(e) => setVt(Math.round(e.currentTarget.scrollLeft / DUNG))} className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 [scrollbar-width:none]">
        {tours.map((t) => <TourCard key={t.key} t={t} p={p} width={DUNG - 12} open={() => open(t)} />)}
      </div>
      <div aria-hidden="true" className="mt-3 flex justify-center gap-1.5">{tours.map((t, i) => <span key={t.key} className={`h-2 rounded-full transition-[width] ${i === vt ? 'w-[18px] bg-[#D0021B]' : `w-2 ${p.dark ? 'bg-slate-600' : 'bg-slate-300'}`}`} />)}</div>
    </div>
  );
}

const THE = 358 / 856;
/** Thẻ thành viên hạng Đồng của khách mẫu, bấm để lật mặt sau như app. */
function TheThanhVien({ p, xem }: { p: Pal; xem: () => void }) {
  const [sau, setSau] = useState(false);
  const mat = 'absolute inset-0 overflow-hidden rounded-[13px] shadow-md [backface-visibility:hidden]';
  return (
    <div className="px-4 pt-5">
      <button type="button" aria-label="Lật thẻ thành viên" onClick={() => setSau((v) => !v)} className="block w-full [perspective:1200px]" style={{ height: 540 * THE }}>
        <span className="relative block size-full transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none" style={{ transform: sau ? 'rotateY(180deg)' : 'none' }}>
          <span className={mat}><img src={asset('dong.webp')} alt="" className="size-full" /><b className="absolute font-semibold uppercase leading-none text-white" style={{ left: 82 * THE, bottom: 68 * THE, fontSize: 42 * THE }}>Quý khách</b></span>
          <span className={`${mat} [transform:rotateY(180deg)]`}><img src={asset('dong-sau.webp')} alt="" className="size-full" /><span className="absolute text-right leading-none text-[#1A1A2E]" style={{ left: 420 * THE, width: 372 * THE, top: 94 * THE, fontSize: 34 * THE }}>Chưa cấp</span></span>
        </span>
      </button>
      <button type="button" onClick={xem} className={`mt-3 block w-full rounded-[20px] border p-4 text-left text-[16px] ${p.card}`}>
        <span className="flex justify-between font-semibold"><span>Điểm tích lũy</span><span><b className="text-[18px]">0</b> / 10.000</span></span>
        <span className={`mt-2 block h-2 rounded-full ${p.dark ? 'bg-slate-700' : 'bg-slate-200'}`}><span className="block h-full w-2 rounded-full bg-[#BC6A34]" /></span>
        <span className={`mt-2 block ${p.muted}`}>Còn 10.000 điểm để lên Bạc</span>
        <span className={`mt-1 block font-bold ${p.accent}`}>Nhấn để xem quyền lợi thành viên →</span>
      </button>
    </div>
  );
}

/** Danh mục tròn trượt ngang, có thanh nhỏ báo đang xem tới đâu. */
function DanhMuc({ children }: { children: ReactNode }) {
  const [x, setX] = useState(0);
  return (
    <div className="mt-5">
      <div onScroll={(e) => { const el = e.currentTarget; setX(el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth)); }} className="flex snap-x gap-1 overflow-x-auto px-3 [scrollbar-width:none]" aria-label="Danh mục tour">{children}</div>
      <div aria-hidden="true" className="mx-auto mt-3 h-1 w-10 rounded-full bg-slate-400/40"><div className="h-full w-5 rounded-full bg-[#D0021B]" style={{ transform: `translateX(${x * 20}px)` }} /></div>
    </div>
  );
}

function ManualCard({ t, p, open }: { t: ManualTour; p: Pal; open: () => void }) {
  return (
    <button type="button" onClick={open} className={`flex w-full items-center gap-3 overflow-hidden rounded-[20px] border p-3 text-left shadow-sm ${p.card}`}>
      <Img src={t.image ? imageUrl(t.image) : ''} className="size-20 shrink-0 rounded-xl object-cover" />
      <span className="min-w-0 flex-1">
        <strong className="line-clamp-2 text-[15px] font-bold">{t.name}</strong>
        <span className={`mt-1 block truncate font-mono text-[12px] ${p.muted}`}>{t.code ? 'Mã: ' + t.code : 'Xem trên website'}</span>
        <span className={`mt-1 block text-[13px] font-bold ${p.accent}`}>Xem chi tiết ›</span>
      </span>
    </button>
  );
}

function Loading({ p, text = 'Đang tải tour...' }: { p: Pal; text?: string }) {
  return <div className={`flex items-center justify-center gap-2 py-6 text-[13px] ${p.muted}`}><span className="size-4 animate-spin rounded-full border-2 border-[#D0021B] border-t-transparent" />{text}</div>;
}
function Fail({ p, error, retry }: { p: Pal; error: unknown; retry: () => void }) {
  return <div className={`py-4 text-center text-[13px] ${p.muted}`}>{loiCua(error)} <button type="button" className="font-bold text-[#D0021B]" onClick={retry}>Thử lại</button></div>;
}
function Empty({ p, icon, title, text, action }: { p: Pal; icon: number; title: string; text: string; action?: ReactNode }) {
  return (
    <div className={`m-4 rounded-[20px] border p-6 text-center ${p.card}`}>
      <div className="text-[40px] text-[#D0021B]">{glyph(icon)}</div>
      <strong className="mt-2 block text-[16px]">{title}</strong>
      <p className={`mt-1 text-[13px] ${p.muted}`}>{text}</p>
      {action}
    </div>
  );
}

function PagedTours({ p, base, open, empty }: { p: Pal; base: string; open: (t: PreviewTour) => void; empty?: ReactNode }) {
  const sep = base.includes('?') ? '&' : '?';
  const { data, error, size, setSize, isLoading, mutate } = useSWRInfinite<{ items: PreviewTour[]; lastPage: number }>((i) => `${base}${sep}page=${i + 1}`, fetcher, { revalidateFirstPage: false });
  const items = data?.flatMap((d) => d.items) ?? [];
  const last = data?.[0]?.lastPage ?? 1;
  const dangTai = isLoading || (size > 0 && data && typeof data[size - 1] === 'undefined');
  return (
    <>
      {items.map((t) => <TourCard key={t.key} t={t} p={p} open={() => open(t)} />)}
      {dangTai && <Loading p={p} />}
      {error && <Fail p={p} error={error} retry={() => mutate()} />}
      {!dangTai && !error && !items.length && empty}
      {!dangTai && !error && size < last && <button type="button" className="w-full py-3 text-[14px] font-bold text-[#D0021B]" onClick={() => setSize(size + 1)}>Xem thêm tour</button>}
    </>
  );
}

function Accordion({ title, p, children, defaultOpen = false }: { title: string; p: Pal; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`overflow-hidden rounded-2xl border ${p.card}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left text-[15px] font-bold">
        {title}<IcChevron open={open} />
      </button>
      {open && <div className={`border-t px-4 py-3 text-[14px] leading-relaxed ${p.line}`}>{children}</div>}
    </div>
  );
}
const Doan = ({ rows, p }: { rows: string[]; p: Pal }) => <div className="flex flex-col gap-1.5">{rows.map((r, i) => <p key={i} className={r.startsWith('•') ? '' : p.muted}>{r}</p>)}</div>;

function TourDetail({ id, name, p, block, back }: { id: string; name?: string; p: Pal; block: (m: string) => void; back: () => void }) {
  const { data: t, error, mutate } = useSWR<PreviewTourDetail>(`/mobile-appearance/preview/tour/${encodeURIComponent(id)}`, fetcher, { shouldRetryOnError: false });
  const [anh, setAnh] = useState(0);
  const [ngay, setNgay] = useState('');
  const nutTron = 'grid size-11 place-items-center rounded-full bg-white/85 text-[#D0021B] shadow';
  if (!t) {
    return (
      <div className="pt-[54px]">
        <div className="flex items-center gap-2 px-3 py-2"><NutLui back={back} dark={p.dark} /><strong className="line-clamp-1 text-[16px]">{name ?? 'Chi tiết tour'}</strong></div>
        {error ? <Fail p={p} error={error} retry={() => mutate()} /> : <Loading p={p} text="Đang tải chi tiết tour..." />}
      </div>
    );
  }
  const dep = t.departures.find((d) => d.code === ngay) ?? t.departures[0];
  return (
    <div>
      <div className="relative h-[286px]">
        <div className="flex size-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]" onScroll={(e) => setAnh(Math.round(e.currentTarget.scrollLeft / W))}>
          {(t.images.length ? t.images : ['']).map((src, i) => <Img key={i} src={src} className="h-full w-[390px] shrink-0 snap-start object-cover" />)}
        </div>
        <div className="absolute inset-x-0 top-[54px] flex items-center justify-between px-4">
          <NutLui back={back} dark={p.dark} />
          <div className="flex gap-2">
            <button type="button" aria-label="Yêu thích" onClick={() => block('Yêu thích cần đăng nhập, bị tắt trong bản xem trước')} className={nutTron}><IcHeart /></button>
            <button type="button" aria-label="Chia sẻ" onClick={() => block('Chia sẻ tour bị tắt trong bản xem trước')} className={nutTron}><IcShare /></button>
          </div>
        </div>
        {thoiLuong(t) && <span className="absolute bottom-7 left-4 rounded-full bg-[#D0021B] px-3 py-1 text-[16px] font-bold text-white">{thoiLuong(t)}</span>}
        {t.images.length > 1 && <span className="absolute bottom-7 right-4 rounded-full bg-black/50 px-2.5 py-1 text-[12px] font-semibold text-white">{anh + 1}/{t.images.length}</span>}
      </div>
      <div className={`relative -mt-4 flex flex-col gap-4 rounded-t-[24px] px-4 pb-5 pt-5 ${p.bg}`}>
        <h3 className="text-[22px] font-bold leading-tight">{t.name}</h3>
        <div className={`flex flex-wrap gap-x-4 gap-y-2 text-[13px] font-semibold ${p.muted}`}>
          {noiKhoiHanh(t.departurePlace) && <span className="flex items-center gap-1.5"><span className={p.accent}><IcPin /></span>Khởi hành {t.departurePlace}</span>}
          {dep?.code && <span className="font-mono">Mã: {dep.code}</span>}
        </div>
        {t.departures.length > 0 && (
          <section className={`rounded-2xl border p-4 ${p.card}`}>
            <strong className="text-[15px]">Chọn ngày khởi hành</strong>
            <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
              {t.departures.map((d) => {
                const on = d.code === dep?.code;
                return (
                  <button type="button" key={d.code} onClick={() => setNgay(d.code)} className={`shrink-0 rounded-xl border px-3 py-2 text-left ${on ? 'border-[#D0021B] bg-[#D0021B]/10' : p.line}`}>
                    <span className={`block text-[14px] font-bold ${on ? 'text-[#D0021B]' : ''}`}>{ngayVN(d.departureDate)}</span>
                    <span className={`block text-[12px] ${p.muted}`}>{vnd(d.price)}{d.seats != null ? ` · còn ${d.seats} chỗ` : ''}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
        {t.featured.length > 0 && <Accordion title="Điểm nổi bật" p={p} defaultOpen><Doan rows={t.featured} p={p} /></Accordion>}
        {t.plans.length > 0 && (
          <Accordion title={`Lịch trình (${t.plans.length} ngày)`} p={p} defaultOpen>
            <ol className="flex flex-col gap-4">
              {t.plans.map((pl, i) => (
                <li key={i} className="relative pl-6">
                  <span className="absolute left-0 top-1 size-3 rounded-full border-2 border-[#D0021B] bg-white" />
                  <span className={`text-[12px] font-bold uppercase ${p.accent}`}>{pl.day || `Ngày ${i + 1}`}</span>
                  <strong className="block text-[15px]">{pl.title}</strong>
                  {pl.meals && <span className={`block text-[12px] ${p.muted}`}>Bữa ăn: {pl.meals}</span>}
                  <details className="mt-1"><summary className={`cursor-pointer text-[13px] font-semibold ${p.accent}`}>Xem chi tiết</summary><div className="mt-1"><Doan rows={pl.content} p={p} /></div></details>
                </li>
              ))}
            </ol>
          </Accordion>
        )}
        {t.included.length > 0 && <Accordion title="Giá bao gồm" p={p}><Doan rows={t.included} p={p} /></Accordion>}
        {t.notIncluded.length > 0 && <Accordion title="Giá chưa bao gồm" p={p}><Doan rows={t.notIncluded} p={p} /></Accordion>}
        {t.terms.map((x) => <Accordion key={x.title} title={x.title} p={p}><Doan rows={x.content} p={p} /></Accordion>)}
      </div>
      <div className={`sticky bottom-0 z-10 flex items-center gap-3 border-t px-4 pb-[30px] pt-3 ${p.card}`}>
        <div className="min-w-0 flex-1">
          <span className={`block text-[16px] font-semibold uppercase ${p.muted}`}>Mỗi khách từ</span>
          <strong className={`block truncate text-[22px] font-bold ${p.accent}`}>{vnd(dep?.price ?? t.price)}</strong>
        </div>
        <button type="button" onClick={() => block('Đặt tour bị tắt trong bản xem trước')} ><NutPill dark={p.dark} className="h-[52px] px-7">Đặt tour</NutPill></button>
      </div>
    </div>
  );
}

/** Đầu trang đỏ của 4 tab (components/TabHeader.tsx). */
function Header({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="relative shrink-0 overflow-hidden rounded-b-[28px] bg-gradient-to-b from-[#B30014] via-[#8A0010] to-[#5C000B] px-4 pb-5 pt-[58px] text-white">
      <img src={asset('Logo_BTT-trimmed.png')} alt="" className="absolute -right-6 bottom-2 h-16 w-[200px] object-contain opacity-10 brightness-0 invert" />
      <strong className="relative line-clamp-1 text-[24px] font-bold">{title}</strong>
      {sub && <div className="relative mt-1 text-[16px] text-white/85">{sub}</div>}
    </header>
  );
}

/** Đầu trang của màn mở chồng lên (danh mục, danh sách): nền thường, nút quay lại tròn. */
function HeaderPhu({ title, back, dark }: { title: string; back: () => void; dark: boolean }) {
  return <header className="flex items-center gap-3 px-4 pb-2 pt-[58px]"><NutLui back={back} dark={dark} /><strong className="line-clamp-2 text-[20px] font-bold leading-snug">{title}</strong></header>;
}

export function MobileHomePreview({ appearance, content, focus, maxHeight }: { appearance: Appearance; content?: MobileContent; focus?: PreviewFocus & { nonce: number }; maxHeight?: number }) {
  const [dark, setDark] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [stack, setStack] = useState<Screen[]>([]);
  const [query, setQuery] = useState('');
  const [tim, setTim] = useState('');
  const [dateMode, setDateMode] = useState<'one' | 'range'>('one');
  const [toast, setToast] = useState('');
  const [historyTab, setHistoryTab] = useState<'history' | 'fav'>('history');
  const scroller = useRef<HTMLDivElement>(null);
  const [wrap, scale] = useScale(maxHeight);
  const screenRef = useRef<HTMLDivElement>(null);
  useDragScroll(screenRef, scale);
  const p = palette(dark);
  // Không truyền nội dung (trang Quản trị Mobile) thì dùng bản đã xuất bản, giống app khách đang thấy.
  const daXuatBan = useSWR<{ published: MobileContent | null }>(content ? null : '/mobile-content', fetcher, { revalidateOnFocus: false });
  const noiDung = content ?? daXuatBan.data?.published ?? NOI_DUNG_GOC;

  const cats = appearance.categories.map((t, i) => ({ t, i })).filter((x) => x.t.enabled);
  const banners = appearance.banners.map((t, i) => ({ t, i })).filter((x) => x.t.enabled);
  const logo = appearance.logo ? imageUrl(appearance.logo) : asset('Logo_BTT-trimmed.png');
  const screen = stack[stack.length - 1];

  const home = useSWR<{ hot: PreviewTour[]; upcoming: PreviewTour[] }>(tab === 'home' ? '/mobile-appearance/preview/home' : null, fetcher, { revalidateOnFocus: false });
  const search = useSWR<ManualTour[]>(tab === 'search' && tim.length >= 2 ? '/mobile-appearance/tour-search?q=' + encodeURIComponent(tim) : null, fetcher, { keepPreviousData: true });

  useEffect(() => { const t = setTimeout(() => setTim(query.trim()), 350); return () => clearTimeout(t); }, [query]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  const top = () => requestAnimationFrame(() => scroller.current?.scrollTo({ top: 0 }));
  const push = (s: Screen) => { setStack((st) => [...st, s]); top(); };
  const back = () => { setStack((st) => st.slice(0, -1)); top(); };
  const goTab = (t: Tab) => { setTab(t); setStack([]); top(); };
  const block = (m: string) => setToast(m);
  const openTour = (key: string, name?: string) => push({ kind: 'tour', key, name });
  const openTile = (group: Group, index: number) => push({ kind: 'category', group, index });

  // Trang quản trị bảo khung chuyển tới đúng danh mục / tour đang sửa.
  useEffect(() => {
    if (!focus) return;
    const thongTin = focus.kind === 'terms' || focus.kind === 'about' || focus.kind === 'faq' || focus.kind === 'profile';
    setTab(thongTin ? 'profile' : 'home');
    if (focus.kind === 'home' || focus.kind === 'profile') setStack([]);
    else if (focus.kind === 'terms') setStack([{ kind: 'terms', tab: focus.tab }]);
    else if (focus.kind === 'about' || focus.kind === 'faq') setStack([{ kind: focus.kind }]);
    else if (focus.kind === 'tour') setStack([{ kind: 'tour', key: focus.key }]);
    else setStack([{ kind: 'category', group: focus.kind === 'category' ? 'categories' : 'banners', index: focus.index }]);
    top();
    // Chỉ chạy khi trang quản trị yêu cầu (nonce đổi), không chạy lại mỗi lần sửa chữ.
  }, [focus?.nonce]);


  let body: ReactNode;
  if (screen?.kind === 'terms') {
    body = <ManDieuKhoan key={`${screen.tab}-${focus?.nonce}`} tabDau={screen.tab} dark={dark} back={back} content={noiDung} />;
  } else if (screen?.kind === 'about') {
    body = <ManGioiThieu dark={dark} back={back} block={block} content={noiDung} />;
  } else if (screen?.kind === 'faq') {
    body = <ManHoiDap dark={dark} back={back} block={block} content={noiDung} />;
  } else if (screen?.kind === 'tour') {
    body = <TourDetail key={screen.key} id={screen.key} name={screen.name} p={p} block={block} back={back} />;
  } else if (screen?.kind === 'category') {
    // Lấy theo vị trí trong cấu hình đang sửa: đổi tên, thêm tour thì khung đổi ngay.
    const tile: Tile = appearance[screen.group][screen.index] ?? { label: 'Danh mục đã xoá', categoryId: 0, image: '', enabled: false };
    const manual = (tile.tours ?? []).filter((t) => t.enabled && t.name.trim());
    const base = tile.categoryId > 0 ? `/mobile-appearance/preview/category?categoryId=${tile.categoryId}` : ''; // 2026-12-24: danh mục có sẵn không còn tự kéo tour website, chỉ hiện tour tự thêm (giống app).
    body = (
      <>
        <HeaderPhu title={tile.label || 'Danh mục'} back={back} dark={dark} />
        <div className="flex flex-col gap-5 p-4">
          {manual.map((t, i) => <TourTuThem key={(t.tourKey ?? t.link) + i} t={t} p={p} open={() => (t.tourKey ? openTour(t.tourKey, t.name) : block('Tour này mở bằng trình duyệt trên website'))} />)}
          {base ? <PagedTours p={p} base={base} open={(t) => openTour(t.key, t.name)} empty={!manual.length && <Empty p={p} icon={61874} title="Chưa có tour" text="Hiện chưa có tour trong danh mục này." />} /> : !manual.length && <Empty p={p} icon={61874} title="Chưa có tour" text="Danh mục chưa có tour. Thêm tour ở cột bên trái." />}
        </div>
      </>
    );
  } else if (screen?.kind === 'list') {
    body = (
      <>
        <HeaderPhu title={screen.title} back={back} dark={dark} />
        <div className="flex flex-col gap-5 p-4">
          {screen.src === 'upcoming' ? <PagedTours p={p} base="/mobile-appearance/preview/list" open={(t) => openTour(t.key, t.name)} /> : home.data?.hot.map((t) => <TourCard key={t.key} t={t} p={p} open={() => openTour(t.key, t.name)} />) ?? <Loading p={p} />}
        </div>
      </>
    );
  } else if (tab === 'search') {
    body = (
      <>
        <Header title="Du lịch" sub="Khám phá hành trình của bạn" />
        <div className="flex flex-col gap-5 p-4">
          <input aria-label="Tìm tour trong bản xem trước" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Bạn muốn tìm tour du lịch nào?" className={`h-12 w-full rounded-2xl border px-4 text-[15px] outline-none focus:border-[#D0021B] ${p.field}`} />
          {cats.length > 0 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
              {cats.map(({ t, i }) => <button type="button" key={i} onClick={() => openTile('categories', i)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-semibold ${p.card}`}>{t.label}</button>)}
            </div>
          )}
          {tim.length >= 2 ? (
            <>
              {search.isLoading && !search.data && <Loading p={p} text="Đang tìm..." />}
              {search.error && <Fail p={p} error={search.error} retry={() => search.mutate()} />}
              {search.data && !search.data.length && <Empty p={p} icon={62819} title="Không tìm thấy tour" text="Thử từ khoá khác ngắn hơn." />}
              {search.data?.map((t) => <TourTuThem key={t.tourKey} t={t} p={p} open={() => t.tourKey && openTour(t.tourKey, t.name)} />)}
            </>
          ) : (
            <>
              <strong className="text-[17px]">Tour sắp khởi hành</strong>
              <PagedTours p={p} base="/mobile-appearance/preview/list" open={(t) => openTour(t.key, t.name)} />
            </>
          )}
        </div>
      </>
    );
  } else if (tab === 'history') {
    body = (
      <>
        <Header title="Lịch sử đặt tour" sub="Theo dõi hành trình của bạn" />
        <div className="flex gap-2 px-4 pt-4">{(['history', 'fav'] as const).map((k) => <button key={k} type="button" onClick={() => setHistoryTab(k)} className={`rounded-full border px-4 py-1.5 text-[13px] font-semibold ${historyTab === k ? 'border-[#D0021B] bg-[#D0021B] text-white' : p.card}`}>{k === 'history' ? 'Lịch sử' : 'Yêu thích'}</button>)}</div>
        <Empty p={p} icon={62942} title={historyTab === 'history' ? 'Chưa có đơn đặt tour' : 'Chưa có tour yêu thích'} text="Bản xem trước dùng tài khoản khách mẫu, không có dữ liệu thật." action={<button type="button" className="mt-4 rounded-xl bg-[#D0021B] px-4 py-2.5 text-[14px] font-bold text-white" onClick={() => goTab('search')}>Khám phá tour</button>} />
      </>
    );
  } else if (tab === 'notifications') {
    body = (
      <>
        <Header title="Thông báo" sub="Tất cả đã đọc" />
        <Empty p={p} icon={62591} title="Chưa có thông báo" text="Thông báo mới sẽ xuất hiện tại đây." />
      </>
    );
  } else if (tab === 'profile') {
    const khoa = (viec: string) => () => block(`"${viec}" cần tài khoản khách, bị tắt trong bản xem trước`);
    const nhom = (ten: string, dong: { icon: number; title: string; sub?: string; onClick: () => void; bat?: boolean }[]) => (
      <section key={ten}>
        <h3 className={`mb-2 pl-1 text-[16px] font-bold uppercase tracking-wider ${p.muted}`}>{ten}</h3>
        <div className={`overflow-hidden rounded-[20px] border ${p.card}`}>
          {dong.map((d, i) => (
            <button key={d.title} type="button" onClick={d.onClick} role={d.bat === undefined ? undefined : 'switch'} aria-checked={d.bat} className={`flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left ${i ? `border-t ${p.line}` : ''}`}>
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-[20px] ${dark ? 'bg-slate-700 text-[#FCA5A5]' : 'bg-[#FDECEE] text-[#C00119]'}`}>{glyph(d.icon)}</span>
              <span className="min-w-0 flex-1"><strong className="block text-[18px] font-semibold">{d.title}</strong>{d.sub && <span className={`block text-[16px] ${p.muted}`}>{d.sub}</span>}</span>
              {d.bat === undefined ? <span className={`text-[18px] ${p.muted}`}>{glyph(62011)}</span> : <span aria-hidden="true" className={`flex h-[30px] w-[50px] shrink-0 rounded-full p-0.5 ${d.bat ? 'justify-end bg-[#D0021B]' : 'justify-start bg-[#D7DAE2]'}`}><span className="size-[26px] rounded-full bg-white shadow" /></span>}
            </button>
          ))}
        </div>
      </section>
    );
    body = (
      <>
        <header className={`rounded-b-[28px] bg-gradient-to-b px-4 pb-14 pt-[62px] text-center text-white ${dark ? 'from-[#2A2E38] to-[#1E222B]' : 'from-[#B30014] via-[#8A0010] to-[#5C000B]'}`}>
          <span className="mx-auto grid size-[88px] place-items-center rounded-full border-4 border-[#BC6A34] bg-white text-[32px] font-bold text-[#B30118]">Q</span>
          <strong className="mt-3 block text-[24px]">Quý khách</strong>
          <button type="button" onClick={khoa('Hạng thành viên')} className="mt-2 rounded-full bg-white/15 px-4 py-1.5 text-[16px] font-semibold">Hạng Đồng · Xem quyền lợi ›</button>
        </header>
        <div className="-mt-9 flex flex-col gap-6 px-4 pb-8">
          <div className={`grid grid-cols-3 rounded-[20px] border py-3.5 text-center text-[16px] leading-tight ${p.card}`}>{([[61910, 'Chuyến sắp đi'], [62327, 'Yêu thích'], [62699, 'Voucher']] as const).map(([icon, x], i) => <span key={x} className={`px-1 ${i ? `border-l ${p.line}` : ''}`}><span className={`text-[20px] ${p.accent}`}>{glyph(icon)}</span><strong className="block text-[22px]">0</strong><span className={p.muted}>{x}</span></span>)}</div>
          {nhom('Tài khoản', [
            { icon: 62636, title: 'Thông tin cá nhân', sub: 'Họ tên, ngày sinh, email', onClick: khoa('Thông tin cá nhân') },
            { icon: 62408, title: 'Mật khẩu & mã PIN', sub: 'Đổi mật khẩu, mã PIN xác nhận đặt tour', onClick: khoa('Mật khẩu & mã PIN') },
          ])}
          {nhom('Hỗ trợ', [
            { icon: 61913, title: `Gọi tổng đài ${noiDung.company.hotline}`, sub: 'Tư vấn & hỗ trợ đặt tour', onClick: () => block('Gọi điện bị tắt trong bản xem trước') },
            { icon: 61973, title: 'Nhắn tin qua Zalo', sub: 'Trao đổi trực tiếp với nhân viên', onClick: () => block('Nhắn Zalo bị tắt trong bản xem trước') },
            { icon: 62334, title: 'Câu hỏi thường gặp', sub: 'Hoàn huỷ, visa, thanh toán, hành lý', onClick: () => push({ kind: 'faq' }) },
            { icon: 61965, title: 'Gửi góp ý', sub: 'Giúp chúng tôi phục vụ tốt hơn', onClick: khoa('Gửi góp ý') },
          ])}
          {nhom('Cài đặt', [
            { icon: 62561, title: 'Giao diện tối', onClick: () => setDark((v) => !v), bat: dark },
            { icon: 62591, title: 'Thông báo khuyến mãi', sub: 'Tour mới, ưu đãi giờ chót', onClick: khoa('Thông báo khuyến mãi'), bat: true },
            { icon: 62132, title: 'Điều khoản & chính sách', sub: 'Điều khoản sử dụng, bảo mật dữ liệu', onClick: () => push({ kind: 'terms' }) },
            { icon: 62361, title: 'Về BenThanh Tourist', sub: 'Giới thiệu, liên hệ, văn phòng', onClick: () => push({ kind: 'about' }) },
          ])}
          <button type="button" onClick={khoa('Đăng xuất')} className={`flex h-14 items-center justify-center gap-2 rounded-[18px] border-[1.5px] text-[18px] font-bold ${dark ? 'border-red-900 bg-[#1A1F2B] text-[#FCA5A5]' : 'border-[#F3C4CA] bg-white text-[#B30118]'}`}><span className="text-[20px]">{glyph(62417)}</span>Đăng xuất</button>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <header className={`shrink-0 px-4 pb-3 pt-[58px] text-white ${dark ? 'bg-[#1e222b]' : 'bg-[#D0021B]'}`}>
          <div className="flex items-center justify-between">
            <img src={logo} alt="BenThanh Tourist" className="h-12 w-[150px] object-contain object-left" />
            <button type="button" onClick={() => goTab('notifications')} aria-label="Xem thông báo" className="text-[24px]">{glyph(62591)}</button>
          </div>
        </header>
        <div className={dark ? 'bg-gradient-to-b from-[#1e222b] to-[#111318]' : 'bg-gradient-to-b from-[#e0f2fe] to-[#f1f5f9]'}>
          <TheThanhVien p={p} xem={() => block('Quyền lợi thành viên cần tài khoản khách')} />
          <div className={`mx-4 mt-5 rounded-[20px] border p-3.5 shadow-sm ${p.card}`}>
            <button type="button" onClick={() => goTab('search')} className={`flex h-12 w-full items-center gap-2 rounded-xl border px-3 text-left text-[15px] ${p.field} ${p.muted}`}>{glyph(62819)} Bạn muốn tìm tour du lịch nào?</button>
            <div className="mt-4 text-[15px] font-bold">Chọn ngày du lịch / khởi hành</div>
            <div className="mt-2 flex text-center text-[20px] font-bold">{(['one', 'range'] as const).map((k) => <button type="button" key={k} onClick={() => setDateMode(k)} className={`w-1/2 py-2.5 ${dateMode === k ? 'border-b-2 border-[#D0021B] text-[#D0021B]' : p.muted}`}>{k === 'one' ? 'Ngày cụ thể' : 'Khoảng ngày'}</button>)}</div>
            <button type="button" onClick={() => goTab('search')} className={`my-3 flex h-12 w-full items-center gap-2 rounded-xl border px-3 text-left text-[15px] ${p.field} ${p.muted}`}><IcCal size={18} />{dateMode === 'one' ? 'Chọn ngày khởi hành' : 'Từ ngày – Đến ngày'}</button>
            <button type="button" onClick={() => goTab('search')} className="h-12 w-full rounded-xl bg-[#D0021B] text-[16px] font-bold text-white">Tìm kiếm</button>
          </div>
          {cats.length > 0 && (
            <DanhMuc>
              {cats.map(({ t: tile, i }) => (
                <button type="button" onClick={() => openTile('categories', i)} key={i} className="w-[100px] shrink-0 snap-start text-center text-[13px] font-bold leading-tight">
                  <div className={`mx-auto mb-1.5 grid size-20 place-items-center overflow-hidden rounded-full border-2 border-[#D0021B] ${dark ? 'bg-[#1e222b]' : 'bg-white'}`}>{tile.image ? <img src={imageUrl(tile.image)} alt="" className="size-[74px] object-contain" /> : <span className={p.muted}>Ảnh</span>}</div>
                  <span className="line-clamp-2">{tile.label}</span>
                </button>
              ))}
            </DanhMuc>
          )}
          {banners.length > 0 && (
            <div className="mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 [scrollbar-width:none]" aria-label="Banner quảng bá">
              {banners.map(({ t, i }) => (
                <button type="button" onClick={() => (t.categoryId > 0 ? openTile('banners', i) : block('Banner chưa gắn danh mục nên không mở gì'))} key={i} className={`h-[150px] w-[300px] shrink-0 snap-center overflow-hidden rounded-[14px] shadow-sm ${dark ? 'bg-[#1e222b]' : 'bg-white'}`}>
                  {t.image ? <img src={imageUrl(t.image)} alt={t.label} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-[14px] font-bold">{t.label}</div>}
                </button>
              ))}
            </div>
          )}
          <section className="mt-6">
            <div className="mb-3 flex items-center justify-between px-4"><strong className="text-[18px] font-bold">Tour hot nhất</strong><button type="button" onClick={() => push({ kind: 'list', title: 'Tour hot nhất', src: 'hot' })} className="text-[13px] font-bold text-[#D0021B]">Xem tất cả →</button></div>
            {home.error ? <Fail p={p} error={home.error} retry={() => home.mutate()} /> : !home.data ? <Loading p={p} /> : (
              <BangChuyen tours={home.data.hot} p={p} open={(t) => openTour(t.key, t.name)} />
            )}
          </section>
          <section className="mt-4 px-4">
            <div className="mb-3 flex items-center justify-between"><strong className="text-[18px] font-bold">Tour sắp khởi hành</strong><button type="button" onClick={() => push({ kind: 'list', title: 'Tour sắp khởi hành', src: 'upcoming' })} className="text-[13px] font-bold text-[#D0021B]">Xem tất cả →</button></div>
            <div className="flex flex-col gap-5">{home.data?.upcoming.slice(0, 4).map((t) => <TourCard key={t.key} t={t} p={p} open={() => openTour(t.key, t.name)} />)}</div>
          </section>
          <section className="px-4 pb-8 pt-4">
            <strong className="text-[18px] font-bold">Tin tức & cẩm nang</strong>
            <p className={`mt-2 text-[13px] ${p.muted}`}>Bản xem trước không tải tin tức.</p>
          </section>
        </div>
      </>
    );
  }

  const tabs: [number, Tab, string][] = [[62339, 'home', 'Tổng quan'], [61874, 'search', 'Du lịch'], [62942, 'history', 'Lịch sử'], [62591, 'notifications', 'Thông báo'], [62636, 'profile', 'Tài khoản']];
  const nenSang = !dark && !!screen && (screen.kind === 'category' || screen.kind === 'list' || screen.kind === 'terms');
  const showTabs = !screen || screen.kind !== 'tour';

  return (
    <div ref={wrap} className="w-full">
      <style>{'@font-face{font-family:MobileIonicons;src:url(/mobile-preview/Ionicons.ttf) format("truetype");font-display:block}.mobile-ionicon{font-family:MobileIonicons;font-weight:normal;font-style:normal;line-height:1}'}</style>
      <div className="mx-auto" style={{ width: (W + BEZEL * 2) * scale, height: (H + BEZEL * 2) * scale }}>
        <div
          className="relative origin-top-left rounded-[64px] bg-[#1b1c20] shadow-[0_0_0_2px_#3a3b40,0_20px_50px_-12px_rgba(0,0,0,0.45)]"
          style={{ width: W + BEZEL * 2, height: H + BEZEL * 2, padding: BEZEL, transform: `scale(${scale})`, fontFamily: '"Be Vietnam Pro", -apple-system, sans-serif' }}
        >
          {/* Nút cạnh máy */}
          <span aria-hidden="true" className="absolute -left-[3px] top-[170px] h-[32px] w-[3px] rounded-l bg-[#2a2b30]" />
          <span aria-hidden="true" className="absolute -left-[3px] top-[220px] h-[60px] w-[3px] rounded-l bg-[#2a2b30]" />
          <span aria-hidden="true" className="absolute -left-[3px] top-[290px] h-[60px] w-[3px] rounded-l bg-[#2a2b30]" />
          <span aria-hidden="true" className="absolute -right-[3px] top-[240px] h-[96px] w-[3px] rounded-r bg-[#2a2b30]" />
          <div ref={screenRef} className={`relative isolate flex size-full select-none flex-col overflow-hidden rounded-[52px] text-[15px] leading-snug [&_input]:select-text ${p.bg}`}>
            {/* Thanh trạng thái + Dynamic Island */}
            <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 z-30 flex h-[54px] items-center justify-between px-8 pt-1 text-[16px] font-semibold ${nenSang ? 'text-[#1A1A2E]' : 'text-white'}`}>
              <span className="w-[54px] text-center">9:41</span>
              <span className="flex items-center gap-1.5">
                <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
                <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.3a9.6 9.6 0 0 1 6.6 2.6l1.1-1.1A11.2 11.2 0 0 0 8 .7 11.2 11.2 0 0 0 .3 3.8l1.1 1.1A9.6 9.6 0 0 1 8 2.3Zm0 3.2a6.4 6.4 0 0 1 4.4 1.8l1.1-1.1A8 8 0 0 0 8 3.9a8 8 0 0 0-5.5 2.3l1.1 1.1A6.4 6.4 0 0 1 8 5.5Zm0 3.2c.9 0 1.6.3 2.2.9L8 11.8 5.8 9.6c.6-.6 1.3-.9 2.2-.9Z" /></svg>
                <svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x="0.5" y="0.5" width="23" height="12" rx="3.5" stroke="currentColor" opacity="0.4" /><rect x="2" y="2" width="20" height="9" rx="2" fill="currentColor" /><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" opacity="0.4" /></svg>
              </span>
            </div>
            <div aria-hidden="true" className="absolute left-1/2 top-[11px] z-40 h-[37px] w-[126px] -translate-x-1/2 rounded-full bg-black" />

            <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Màn hình app Mobile xem trước" tabIndex={0}>
              {body}
            </div>

            {/* Nút chatbot và Zalo nổi như app thật: bị khoá */}
            {showTabs && (
              <div className="absolute bottom-[104px] right-4 z-20 flex flex-col gap-3">
                <button type="button" aria-label="Nhắn Zalo với nhân viên" onClick={() => block('Gọi / nhắn nhân viên bị tắt trong bản xem trước')} className="grid size-12 place-items-center rounded-full bg-[#0068FF] text-[13px] font-bold text-white shadow-lg">Zalo</button>
                <button type="button" aria-label="Chatbot bttAI" onClick={() => block('Chatbot bị tắt trong bản xem trước')} className="grid size-14 place-items-center rounded-full bg-gradient-to-br from-[#F0323F] to-[#B8001A] text-white shadow-lg">
                  <Svg size={26}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></Svg>
                </button>
              </div>
            )}

            {toast && (
              <div role="status" className="absolute inset-x-6 bottom-[110px] z-50 flex items-center gap-2 rounded-2xl bg-black/85 px-4 py-3 text-[14px] text-white shadow-xl backdrop-blur">
                <Svg size={20}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></Svg>
                <span className="flex-1">{toast}</span>
              </div>
            )}

            {showTabs && (
              <nav className={`relative z-20 flex shrink-0 gap-1 border-t px-3 pb-[30px] pt-2 ${p.card}`}>
                {tabs.map(([icon, key, label]) => {
                  const on = tab === key && !screen;
                  return (
                    <button type="button" key={key} aria-label={label} aria-current={on ? 'page' : undefined} onClick={() => goTab(key)} className={`flex h-12 items-center justify-center gap-1.5 rounded-2xl transition-[flex] ${on ? 'flex-[2.2] bg-gradient-to-br from-[#F0323F] to-[#B8001A] font-bold text-white' : 'flex-1 ' + p.muted}`}>
                      <span className="text-[22px]">{glyph(icon)}</span>{on && <span className="text-[12px]">{label}</span>}
                    </button>
                  );
                })}
              </nav>
            )}
            <div aria-hidden="true" className={`pointer-events-none absolute bottom-2 left-1/2 z-50 h-[5px] w-[134px] -translate-x-1/2 rounded-full ${dark ? 'bg-white/80' : 'bg-black/80'}`} />
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { goTab('home'); }}>Về trang chủ</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDark((v) => !v)}>{dark ? 'Giao diện sáng' : 'Giao diện tối'}</button>
      </div>
      <p className="mt-2 text-center text-xs text-muted">Tour thật từ website. Đặt tour, chatbot, gọi nhân viên, đăng nhập bị khoá.</p>
    </div>
  );
}
