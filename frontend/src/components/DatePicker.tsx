import { useEffect, useId, useMemo, useRef, useState } from 'react';

/** Chọn ngày: hiện dd/mm/yyyy (không phụ thuộc ngôn ngữ trình duyệt), lịch bắt đầu từ Thứ Hai. Giá trị trao đổi là chuỗi yyyy-mm-dd, rỗng là chưa chọn. */

const THU = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const pad = (n: number) => String(n).padStart(2, '0');
export const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
function parse(iso: string): { y: number; m: number; d: number } | null {
  const k = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return k ? { y: +k[1], m: +k[2] - 1, d: +k[3] } : null;
}
export function hienNgay(iso: string) {
  const p = parse(iso);
  return p ? `${pad(p.d)}/${pad(p.m + 1)}/${p.y}` : '';
}
const homNayIso = () => {
  const n = new Date();
  return toIso(n.getFullYear(), n.getMonth(), n.getDate());
};

type Props = {
  value: string;
  onChange: (iso: string) => void;
  label: string;
  min?: string;
  max?: string;
  /** Cho phép xoá ngày đã chọn (để trống). */
  clearable?: boolean;
  placeholder?: string;
  className?: string;
  /** Bảng lịch canh theo mép phải của ô (dùng cho ô nằm bên phải để không tràn ra ngoài hộp). */
  alignRight?: boolean;
};

export function DatePicker({ value, onChange, label, min, max, clearable = true, placeholder = 'dd/mm/yyyy', className = '', alignRight }: Props) {
  const [open, setOpen] = useState(false);
  const nut = useRef<HTMLButtonElement>(null);
  const bang = useRef<HTMLDivElement>(null);
  const id = useId();
  const dangChon = parse(value);
  const [thang, setThang] = useState(() => {
    const p = parse(value) ?? parse(homNayIso())!;
    return { y: p.y, m: p.m };
  });
  const goc = useRef<HTMLDivElement>(null);
  const homNay = homNayIso();

  useEffect(() => {
    if (!open) return;
    const p = parse(value) ?? parse(homNayIso())!;
    setThang({ y: p.y, m: p.m });
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const dong = () => setOpen(false);
    const ngoai = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (!goc.current?.contains(t)) dong();
    };
    const phim = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dong();
        nut.current?.focus();
      }
    };
    document.addEventListener('mousedown', ngoai);
    document.addEventListener('touchstart', ngoai);
    document.addEventListener('keydown', phim, true);
    return () => {
      document.removeEventListener('mousedown', ngoai);
      document.removeEventListener('touchstart', ngoai);
      document.removeEventListener('keydown', phim, true);
    };
  }, [open]);

  const luoi = useMemo(() => {
    const dauThang = new Date(thang.y, thang.m, 1);
    const lech = (dauThang.getDay() + 6) % 7; // Thứ Hai = 0
    const soNgay = new Date(thang.y, thang.m + 1, 0).getDate();
    const o: (number | null)[] = Array(lech).fill(null);
    for (let d = 1; d <= soNgay; d++) o.push(d);
    while (o.length % 7) o.push(null);
    return o;
  }, [thang]);

  const nhay = (soThang: number) => {
    const d = new Date(thang.y, thang.m + soThang, 1);
    setThang({ y: d.getFullYear(), m: d.getMonth() });
  };
  const ngoaiKhoang = (iso: string) => (!!min && iso < min) || (!!max && iso > max);
  const chon = (iso: string) => {
    if (ngoaiKhoang(iso)) return;
    onChange(iso);
    setOpen(false);
    nut.current?.focus();
  };
  const nam = thang.y;
  const dsNam = Array.from({ length: 12 }, (_, i) => nam - 8 + i);

  return (
    <div ref={goc} className="relative min-w-0">
      <button
        ref={nut}
        type="button"
        aria-label={`${label}${value ? `, đang chọn ${hienNgay(value)}` : ', chưa chọn'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 text-left text-sm text-ink ${className}`}
      >
        <span className={value ? '' : 'text-muted'}>{value ? hienNgay(value) : placeholder}</span>
        <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>
      {open && (
          <div
            ref={bang}
            id={id}
            role="dialog"
            aria-label={`Chọn ${label.toLowerCase()}`}
            className={`absolute top-full z-50 mt-1.5 w-[min(320px,calc(100vw-32px))] rounded-2xl border border-line bg-surface p-3 text-ink shadow-xl ${alignRight ? 'right-0' : 'left-0'}`}
          >
            <div className="mb-2 flex items-center gap-1">
              <button type="button" aria-label="Tháng trước" onClick={() => nhay(-1)} className="btn btn-ghost btn-icon size-11 text-xl">‹</button>
              <select
                aria-label="Tháng"
                value={thang.m}
                onChange={(e) => setThang({ ...thang, m: +e.target.value })}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-sm font-semibold text-ink"
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i}>Tháng {i + 1}</option>
                ))}
              </select>
              <select
                aria-label="Năm"
                value={thang.y}
                onChange={(e) => setThang({ ...thang, y: +e.target.value })}
                className="min-h-11 w-[84px] rounded-lg border border-line bg-surface px-2 text-sm font-semibold text-ink"
              >
                {dsNam.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <button type="button" aria-label="Tháng sau" onClick={() => nhay(1)} className="btn btn-ghost btn-icon size-11 text-xl">›</button>
            </div>
            <div className="grid grid-cols-7 text-center text-xs font-semibold text-muted">
              {THU.map((t) => (
                <div key={t} className="py-1">{t}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {luoi.map((d, i) => {
                if (d === null) return <div key={i} />;
                const iso = toIso(thang.y, thang.m, d);
                const chonRoi = iso === value;
                const khoa = ngoaiKhoang(iso);
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={khoa}
                    aria-label={hienNgay(iso)}
                    aria-pressed={chonRoi}
                    onClick={() => chon(iso)}
                    className={`mx-auto flex size-11 items-center justify-center rounded-full text-sm ${
                      chonRoi ? 'bg-brand font-semibold text-white' : iso === homNay ? 'border border-brand font-semibold text-brand-text' : 'text-ink hover:bg-fill'
                    } ${khoa ? 'cursor-not-allowed opacity-30 hover:bg-transparent' : ''}`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
              {clearable && dangChon ? (
                <button type="button" onClick={() => { onChange(''); setOpen(false); nut.current?.focus(); }} className="btn btn-ghost min-h-11 px-3 text-sm">Xoá ngày</button>
              ) : (
                <span />
              )}
              <button type="button" disabled={ngoaiKhoang(homNay)} onClick={() => chon(homNay)} className="btn btn-secondary min-h-11 px-4 text-sm">Hôm nay</button>
            </div>
          </div>
      )}
    </div>
  );
}
