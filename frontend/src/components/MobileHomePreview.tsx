import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import { fetcher, loiCua } from '@/lib/api';
import { ManDieuKhoan, ManGioiThieu } from './mobile/ManHinhThongTin';
import { imageUrl, ngayVN, thoiLuong, vnd, type Appearance, type ManualTour, type PreviewTour, type PreviewTourDetail, type Tile } from './mobile/types';

/**
 * Khung iPhone xem trước app Mobile ngay trong trang quản trị. Dùng cấu hình đang sửa (chưa cần xuất bản)
 * và tour thật từ website qua backend (chỉ đọc). Bấm được mọi nơi như trên điện thoại, trừ những việc
 * ghi dữ liệu hoặc liên hệ thật: đặt tour, chatbot, gọi / nhắn nhân viên, đăng nhập, yêu thích.
 */

export type PreviewFocus = { kind: 'home' } | { kind: 'category'; index: number } | { kind: 'banner'; index: number } | { kind: 'tour'; key: string };

type Group = 'categories' | 'banners';
type Screen = { kind: 'category'; group: Group; index: number } | { kind: 'tour'; key: string; name?: string } | { kind: 'list'; title: string; src: 'hot' | 'upcoming' } | { kind: 'terms' } | { kind: 'about' };
type Tab = 'home' | 'search' | 'history' | 'notifications' | 'profile';

const W = 390;
const H = 844;
const BEZEL = 12;
const glyph = (code: number) => <span aria-hidden="true" className="mobile-ionicon">{String.fromCodePoint(code)}</span>;
const asset = (name: string) => '/mobile-preview/' + name;

function Svg({ children, size = 22, className = '' }: { children: ReactNode; size?: number; className?: string }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>{children}</svg>;
}
const IcBack = () => <Svg><path d="m15 18-6-6 6-6" /></Svg>;
const IcHeart = () => <Svg><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" /></Svg>;
const IcShare = () => <Svg><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13" /></Svg>;
const IcCal = ({ size = 16 }: { size?: number }) => <Svg size={size}><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></Svg>;
const IcPin = () => <Svg size={16}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></Svg>;
const IcClock = () => <Svg size={16}><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></Svg>;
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

function TourCard({ t, p, open, width }: { t: PreviewTour; p: Pal; open: () => void; width?: number }) {
  const region = t.image.includes('/nuoc-ngoai/') ? 'Nước ngoài' : t.image.includes('/trong-nuoc/') ? 'Trong nước' : '';
  return (
    <button type="button" onClick={open} style={width ? { width } : undefined} className={`block shrink-0 overflow-hidden rounded-[20px] border text-left shadow-sm ${p.card} ${width ? 'snap-start' : 'w-full'}`}>
      <div className="relative h-44 w-full">
        <Img src={t.image} className="size-full object-cover" />
        {region && <span className={`absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${p.dark ? 'bg-slate-900/90' : 'bg-white/90 text-[#B30118]'}`}>{region}</span>}
        {thoiLuong(t) && <span className={`absolute bottom-3 left-3 rounded-xl px-2.5 py-1 text-[11px] font-black uppercase text-white ${p.dark ? 'bg-slate-700/95' : 'bg-[#D0021B]/90'}`}>{thoiLuong(t)}</span>}
      </div>
      <div className="relative flex flex-col gap-3 px-4 pb-4 pt-3.5">
        <div aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-16 ${p.dark ? 'bg-slate-500/20' : 'bg-[#D0021B]/10'}`} style={{ clipPath: 'polygon(0 30%,25% 10%,50% 30%,75% 10%,100% 30%,100% 100%,0 100%)' }} />
        <strong className="relative line-clamp-2 text-[17px] font-black leading-snug">{t.name}</strong>
        <div className="relative flex items-center justify-between gap-2 text-[13px]">
          <span className={`flex min-w-0 items-center gap-1.5 font-semibold ${p.muted}`}><span className={p.accent}><IcCal /></span><span className="truncate">{t.departureDate ? ngayVN(t.departureDate) : 'Liên hệ'}</span></span>
          <span className={`shrink-0 text-[16px] font-black ${p.accent}`}>{vnd(t.price)}</span>
        </div>
        <span className="relative ml-auto rounded-xl bg-[#D0021B] px-4 py-2 text-[13px] font-bold text-white">Xem chi tiết</span>
      </div>
    </button>
  );
}

function ManualCard({ t, p, open }: { t: ManualTour; p: Pal; open: () => void }) {
  return (
    <button type="button" onClick={open} className={`flex w-full items-center gap-3 overflow-hidden rounded-[20px] border p-3 text-left shadow-sm ${p.card}`}>
      <Img src={t.image ? imageUrl(t.image) : ''} className="size-20 shrink-0 rounded-xl object-cover" />
      <span className="min-w-0 flex-1">
        <strong className="line-clamp-2 text-[15px] font-black">{t.name}</strong>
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
  const nutTron = 'grid size-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur';
  if (!t) {
    return (
      <div className="pt-[54px]">
        <div className="flex items-center gap-2 px-3 py-2"><button type="button" aria-label="Quay lại" onClick={back} className={`grid size-10 place-items-center rounded-full ${p.card} border`}><IcBack /></button><strong className="line-clamp-1 text-[16px]">{name ?? 'Chi tiết tour'}</strong></div>
        {error ? <Fail p={p} error={error} retry={() => mutate()} /> : <Loading p={p} text="Đang tải chi tiết tour..." />}
      </div>
    );
  }
  const dep = t.departures.find((d) => d.code === ngay) ?? t.departures[0];
  return (
    <div>
      <div className="relative h-[300px]">
        <div className="flex size-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]" onScroll={(e) => setAnh(Math.round(e.currentTarget.scrollLeft / W))}>
          {(t.images.length ? t.images : ['']).map((src, i) => <Img key={i} src={src} className="h-full w-[390px] shrink-0 snap-start object-cover" />)}
        </div>
        <div className="absolute inset-x-0 top-[54px] flex items-center justify-between px-4">
          <button type="button" aria-label="Quay lại" onClick={back} className={nutTron}><IcBack /></button>
          <div className="flex gap-2">
            <button type="button" aria-label="Chia sẻ" onClick={() => block('Chia sẻ tour bị tắt trong bản xem trước')} className={nutTron}><IcShare /></button>
            <button type="button" aria-label="Yêu thích" onClick={() => block('Yêu thích cần đăng nhập, bị tắt trong bản xem trước')} className={nutTron}><IcHeart /></button>
          </div>
        </div>
        {t.images.length > 1 && <span className="absolute bottom-6 right-4 rounded-full bg-black/50 px-2.5 py-1 text-[12px] font-semibold text-white">{anh + 1}/{t.images.length}</span>}
      </div>
      <div className={`relative -mt-4 flex flex-col gap-4 rounded-t-[24px] px-4 pb-5 pt-5 ${p.bg}`}>
        <h3 className="text-[22px] font-black leading-tight">{t.name}</h3>
        <div className={`flex flex-wrap gap-x-4 gap-y-2 text-[13px] font-semibold ${p.muted}`}>
          {thoiLuong(t) && <span className="flex items-center gap-1.5"><span className={p.accent}><IcClock /></span>{thoiLuong(t)}</span>}
          {t.departurePlace && <span className="flex items-center gap-1.5"><span className={p.accent}><IcPin /></span>Khởi hành {t.departurePlace}</span>}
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
          <span className={`block text-[12px] ${p.muted}`}>Giá từ</span>
          <strong className={`block truncate text-[20px] font-black ${p.accent}`}>{vnd(dep?.price ?? t.price)}</strong>
        </div>
        <button type="button" onClick={() => block('Đặt tour bị tắt trong bản xem trước')} className="rounded-2xl bg-gradient-to-br from-[#F0323F] to-[#B8001A] px-6 py-3.5 text-[15px] font-bold text-white">Đặt tour ngay</button>
      </div>
    </div>
  );
}

function Header({ title, sub, back }: { title: string; sub?: string; back?: () => void }) {
  return (
    <header className="shrink-0 rounded-b-[24px] bg-gradient-to-br from-[#b30014] to-[#5c000b] px-4 pb-5 pt-[58px] text-white">
      <div className="flex items-center gap-2">
        {back && <button type="button" aria-label="Quay lại" onClick={back} className="-ml-2 grid size-10 place-items-center"><IcBack /></button>}
        <strong className="line-clamp-1 text-[22px] font-black">{title}</strong>
      </div>
      {sub && <div className="mt-1 text-[13px] text-white/80">{sub}</div>}
    </header>
  );
}

export function MobileHomePreview({ appearance, focus, maxHeight }: { appearance: Appearance; focus?: PreviewFocus & { nonce: number }; maxHeight?: number }) {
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
    setTab('home');
    if (focus.kind === 'home') setStack([]);
    else if (focus.kind === 'tour') setStack([{ kind: 'tour', key: focus.key }]);
    else setStack([{ kind: 'category', group: focus.kind === 'category' ? 'categories' : 'banners', index: focus.index }]);
    top();
    // Chỉ chạy khi trang quản trị yêu cầu (nonce đổi), không chạy lại mỗi lần sửa chữ.
  }, [focus?.nonce]);


  let body: ReactNode;
  if (screen?.kind === 'terms') {
    body = <ManDieuKhoan dark={dark} back={back} block={block} />;
  } else if (screen?.kind === 'about') {
    body = <ManGioiThieu dark={dark} back={back} block={block} />;
  } else if (screen?.kind === 'tour') {
    body = <TourDetail key={screen.key} id={screen.key} name={screen.name} p={p} block={block} back={back} />;
  } else if (screen?.kind === 'category') {
    // Lấy theo vị trí trong cấu hình đang sửa: đổi tên, thêm tour thì khung đổi ngay.
    const tile: Tile = appearance[screen.group][screen.index] ?? { label: 'Danh mục đã xoá', categoryId: 0, image: '', enabled: false };
    const manual = (tile.tours ?? []).filter((t) => t.enabled && t.name.trim());
    const base = tile.categoryId > 0 ? `/mobile-appearance/preview/category?categoryId=${tile.categoryId}` : ''; // 2026-12-24: danh mục có sẵn không còn tự kéo tour website, chỉ hiện tour tự thêm (giống app).
    body = (
      <>
        <Header title={tile.label || 'Danh mục'} sub={manual.length ? `${manual.length} tour được chọn` : undefined} back={back} />
        <div className="flex flex-col gap-4 p-4">
          {manual.map((t, i) => <ManualCard key={(t.tourKey ?? t.link) + i} t={t} p={p} open={() => (t.tourKey ? openTour(t.tourKey, t.name) : block('Tour này mở bằng trình duyệt trên website'))} />)}
          {base ? <PagedTours p={p} base={base} open={(t) => openTour(t.key, t.name)} empty={!manual.length && <Empty p={p} icon={61874} title="Chưa có tour" text="Hiện chưa có tour trong danh mục này." />} /> : !manual.length && <Empty p={p} icon={61874} title="Chưa có tour" text="Danh mục chưa có tour. Thêm tour ở cột bên trái." />}
        </div>
      </>
    );
  } else if (screen?.kind === 'list') {
    body = (
      <>
        <Header title={screen.title} back={back} />
        <div className="flex flex-col gap-4 p-4">
          {screen.src === 'upcoming' ? <PagedTours p={p} base="/mobile-appearance/preview/list" open={(t) => openTour(t.key, t.name)} /> : home.data?.hot.map((t) => <TourCard key={t.key} t={t} p={p} open={() => openTour(t.key, t.name)} />) ?? <Loading p={p} />}
        </div>
      </>
    );
  } else if (tab === 'search') {
    body = (
      <>
        <Header title="Du lịch" sub="Khám phá hành trình của bạn" />
        <div className="flex flex-col gap-4 p-4">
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
              {search.data?.map((t) => <ManualCard key={t.tourKey} t={t} p={p} open={() => t.tourKey && openTour(t.tourKey, t.name)} />)}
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
    const row = (label: string, onClick?: () => void) => <button key={label} type="button" onClick={onClick ?? (() => block(`"${label}" cần tài khoản khách, bị tắt trong bản xem trước`))} className={`flex w-full items-center justify-between border-t py-3 text-left text-[15px] first:border-t-0 ${p.line}`}>{label}<span className={p.muted}>›</span></button>;
    body = (
      <>
        <Header title="Tài khoản" sub="Quản lý thông tin cá nhân" />
        <div className="flex flex-col gap-4 p-4">
          <div className={`rounded-[20px] border p-4 ${p.card}`}>
            <div className="flex items-center gap-3"><span className="grid size-14 place-items-center rounded-full bg-[#D0021B] text-[20px] font-bold text-white">Q</span><div><strong className="text-[17px]">Quý khách</strong><div className={`text-[13px] ${p.muted}`}>Thành viên Đồng · tài khoản mẫu</div></div></div>
            <div className="mt-4 grid grid-cols-3 text-center text-[12px]">{['Chuyến sắp đi', 'Tour yêu thích', 'Voucher'].map((x) => <span key={x}><strong className="block text-[18px]">0</strong>{x}</span>)}</div>
          </div>
          <div className={`rounded-[20px] border px-4 py-2 ${p.card}`}><h3 className="pt-2 text-[13px] font-bold uppercase text-slate-400">Tài khoản</h3>{['Thông tin cá nhân', 'Voucher của tôi', 'Mật khẩu & mã PIN'].map((x) => row(x))}</div>
          <div className={`rounded-[20px] border px-4 py-2 ${p.card}`}><h3 className="pt-2 text-[13px] font-bold uppercase text-slate-400">Hỗ trợ</h3>{['Câu hỏi thường gặp', 'Góp ý'].map((x) => row(x))}</div>
          <div className={`rounded-[20px] border px-4 py-2 ${p.card}`}><h3 className="pt-2 text-[13px] font-bold uppercase text-slate-400">Cài đặt</h3>{row(`Giao diện ${dark ? 'tối' : 'sáng'} · bấm để đổi`, () => setDark((v) => !v))}{row('Điều khoản & chính sách', () => push({ kind: 'terms' }))}{row('Về BenThanh Tourist', () => push({ kind: 'about' }))}</div>
          <button type="button" onClick={() => block('Đăng nhập bị tắt trong bản xem trước')} className="rounded-2xl border border-[#D0021B] py-3 text-[15px] font-bold text-[#D0021B]">Đăng nhập</button>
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
          <div className="px-5 pt-5">
            <button type="button" onClick={() => block('Thẻ thành viên cần tài khoản khách')} className="block w-full rounded-[22px] bg-gradient-to-br from-[#c8650e] to-[#7a3208] p-4 text-left text-[#fff0d0] shadow-md">
              <div className="flex items-center justify-between"><img src={asset('Logo_BTT-trimmed.png')} className="h-8 w-[100px] object-contain object-left" alt="" /><span className="rounded-full border border-amber-200/40 bg-amber-200/20 px-3 py-1 text-[12px] font-bold">Đồng</span></div>
              <div className="mt-3 flex items-end justify-between"><div className="grid h-9 w-12 grid-cols-3 gap-px rounded-md border border-amber-100/70 bg-amber-200/60 p-1">{Array.from({ length: 9 }, (_, i) => <span key={i} className="rounded-[1px] border border-amber-900/40" />)}</div><div className="text-right"><div className="text-[10px] font-bold tracking-wider text-amber-100/80">ĐIỂM TÍCH LŨY</div><strong className="text-[30px] leading-none">0</strong></div></div>
              <div className="mt-3 border-t border-amber-200/40 pt-2"><div className="text-[10px] tracking-wider text-amber-100/80">CHỦ THẺ</div><div className="text-[17px] font-extrabold tracking-wide">QUÝ KHÁCH</div><div className="mt-2 h-1.5 rounded-full bg-amber-200/40" /><div className="mt-1 flex justify-between text-[10px]"><span>0 điểm</span><span>↑ Bạc</span></div></div>
            </button>
          </div>
          <div className={`mx-4 mt-5 rounded-[20px] border p-3.5 shadow-sm ${p.card}`}>
            <button type="button" onClick={() => goTab('search')} className={`flex h-12 w-full items-center gap-2 rounded-xl border px-3 text-left text-[15px] ${p.field} ${p.muted}`}>{glyph(62819)} Bạn muốn tìm tour du lịch nào?</button>
            <div className="mt-4 text-[15px] font-bold">Chọn ngày du lịch / khởi hành</div>
            <div className="mt-2 flex text-center text-[15px] font-bold">{(['one', 'range'] as const).map((k) => <button type="button" key={k} onClick={() => setDateMode(k)} className={`w-1/2 py-2.5 ${dateMode === k ? 'border-b-2 border-[#D0021B] text-[#D0021B]' : p.muted}`}>{k === 'one' ? 'Ngày cụ thể' : 'Khoảng ngày'}</button>)}</div>
            <button type="button" onClick={() => goTab('search')} className={`my-3 flex h-12 w-full items-center gap-2 rounded-xl border px-3 text-left text-[15px] ${p.field} ${p.muted}`}><IcCal size={18} />{dateMode === 'one' ? 'Chọn ngày khởi hành' : 'Từ ngày – Đến ngày'}</button>
            <button type="button" onClick={() => goTab('search')} className="h-12 w-full rounded-xl bg-[#D0021B] text-[16px] font-bold text-white">Tìm kiếm</button>
          </div>
          {cats.length > 0 && (
            <div className="mt-5 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" aria-label="Danh mục tour">
              {cats.map(({ t: tile, i }) => (
                <button type="button" onClick={() => openTile('categories', i)} key={i} className="w-[76px] shrink-0 snap-start text-center text-[10px] font-extrabold leading-tight">
                  <div className={`mx-auto mb-1.5 grid size-[64px] place-items-center overflow-hidden rounded-full border-2 border-[#D0021B] ${dark ? 'bg-[#1e222b]' : 'bg-white'}`}>{tile.image ? <img src={imageUrl(tile.image)} alt="" className="size-[58px] object-contain" /> : <span className={`text-[10px] ${p.muted}`}>Ảnh</span>}</div>
                  <span className="line-clamp-2">{tile.label}</span>
                </button>
              ))}
            </div>
          )}
          {banners.length > 0 && (
            <div className="mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 [scrollbar-width:none]" aria-label="Banner quảng bá">
              {banners.map(({ t, i }) => (
                <button type="button" onClick={() => (t.categoryId > 0 ? openTile('banners', i) : block('Banner chưa gắn danh mục nên không mở gì'))} key={i} className={`aspect-[2/1] w-[330px] shrink-0 snap-center overflow-hidden rounded-2xl shadow-sm ${dark ? 'bg-[#1e222b]' : 'bg-white'}`}>
                  {t.image ? <img src={imageUrl(t.image)} alt={t.label} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-[14px] font-bold">{t.label}</div>}
                </button>
              ))}
            </div>
          )}
          <section className="mt-6">
            <div className="mb-3 flex items-center justify-between px-4"><strong className="text-[18px] font-black">Tour hot nhất</strong><button type="button" onClick={() => push({ kind: 'list', title: 'Tour hot nhất', src: 'hot' })} className="text-[13px] font-bold text-[#D0021B]">Xem tất cả →</button></div>
            {home.error ? <Fail p={p} error={home.error} retry={() => home.mutate()} /> : !home.data ? <Loading p={p} /> : (
              <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
                {home.data.hot.map((t) => <TourCard key={t.key} t={t} p={p} width={300} open={() => openTour(t.key, t.name)} />)}
              </div>
            )}
          </section>
          <section className="mt-4 px-4">
            <div className="mb-3 flex items-center justify-between"><strong className="text-[18px] font-black">Tour sắp khởi hành</strong><button type="button" onClick={() => push({ kind: 'list', title: 'Tour sắp khởi hành', src: 'upcoming' })} className="text-[13px] font-bold text-[#D0021B]">Xem tất cả →</button></div>
            <div className="flex flex-col gap-4">{home.data?.upcoming.slice(0, 4).map((t) => <TourCard key={t.key} t={t} p={p} open={() => openTour(t.key, t.name)} />)}</div>
          </section>
          <section className="px-4 pb-8 pt-4">
            <strong className="text-[18px] font-black">Tin tức & cẩm nang</strong>
            <p className={`mt-2 text-[13px] ${p.muted}`}>Bản xem trước không tải tin tức.</p>
          </section>
        </div>
      </>
    );
  }

  const tabs: [number, Tab, string][] = [[62339, 'home', 'Tổng quan'], [61874, 'search', 'Du lịch'], [62942, 'history', 'Lịch sử'], [62591, 'notifications', 'Thông báo'], [62636, 'profile', 'Tài khoản']];
  const showTabs = !screen || screen.kind !== 'tour';

  return (
    <div ref={wrap} className="w-full">
      <style>{'@font-face{font-family:MobileIonicons;src:url(/mobile-preview/Ionicons.ttf) format("truetype");font-display:block}.mobile-ionicon{font-family:MobileIonicons;font-weight:normal;font-style:normal;line-height:1}'}</style>
      <div className="mx-auto" style={{ width: (W + BEZEL * 2) * scale, height: (H + BEZEL * 2) * scale }}>
        <div
          className="relative origin-top-left rounded-[64px] bg-[#1b1c20] shadow-[0_0_0_2px_#3a3b40,0_20px_50px_-12px_rgba(0,0,0,0.45)]"
          style={{ width: W + BEZEL * 2, height: H + BEZEL * 2, padding: BEZEL, transform: `scale(${scale})`, fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Be Vietnam Pro", sans-serif' }}
        >
          {/* Nút cạnh máy */}
          <span aria-hidden="true" className="absolute -left-[3px] top-[170px] h-[32px] w-[3px] rounded-l bg-[#2a2b30]" />
          <span aria-hidden="true" className="absolute -left-[3px] top-[220px] h-[60px] w-[3px] rounded-l bg-[#2a2b30]" />
          <span aria-hidden="true" className="absolute -left-[3px] top-[290px] h-[60px] w-[3px] rounded-l bg-[#2a2b30]" />
          <span aria-hidden="true" className="absolute -right-[3px] top-[240px] h-[96px] w-[3px] rounded-r bg-[#2a2b30]" />
          <div ref={screenRef} className={`relative isolate flex size-full select-none flex-col overflow-hidden rounded-[52px] text-[15px] leading-snug [&_input]:select-text ${p.bg}`}>
            {/* Thanh trạng thái + Dynamic Island */}
            <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 z-30 flex h-[54px] items-center justify-between px-8 pt-1 text-[16px] font-semibold text-white`}>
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
                <button type="button" aria-label="Nhắn Zalo với nhân viên" onClick={() => block('Gọi / nhắn nhân viên bị tắt trong bản xem trước')} className="grid size-12 place-items-center rounded-full bg-[#0068FF] text-[13px] font-black text-white shadow-lg">Zalo</button>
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
