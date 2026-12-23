import { useCallback, useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { fetcher, loiCua } from '@/lib/api';
import { Segmented, Switch, inputClass } from '@/components/ui';
import { imageUrl, linkTourHopLe, MAX_TOURS, type ManualTour } from './types';

type Mode = 'name' | 'code' | 'link';
const MODES: { key: Mode; label: string }[] = [
  { key: 'name', label: 'Tên tour' },
  { key: 'code', label: 'Mã tour' },
  { key: 'link', label: 'Link tour' },
];
const PLACEHOLDER: Record<Mode, string> = {
  name: 'Gõ tên tour, ví dụ "Nhật Bản mùa thu"',
  code: 'Mã đợt, ví dụ A06.FIT.CN.200127.A',
  link: 'https://benthanhtourist.com/tour/...',
};

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="btn btn-ghost btn-icon shrink-0 disabled:opacity-30">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
    </button>
  );
}

/** Thêm tour vào danh mục bằng 3 cách: gõ tên (gợi ý ngay như hộp Chốt tour), mã tour, hoặc link website. */
export function TourAdder({ tours, change, onPreview }: { tours: ManualTour[]; change: (v: ManualTour[]) => void; onPreview?: (key: string) => void }) {
  const [mode, setMode] = useState<Mode>('name');
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const full = tours.length >= MAX_TOURS;
  const value = input.trim();
  const linkSai = mode === 'link' && value.length > 0 && !linkTourHopLe(value);

  // Tên: gợi ý ngay khi gõ (trễ 300 ms). Mã và link: tra khi bấm Enter hoặc dán link đúng.
  useEffect(() => {
    if (mode !== 'name') return;
    const t = setTimeout(() => setQuery(value.length >= 2 ? value : ''), 300);
    return () => clearTimeout(t);
  }, [value, mode]);
  useEffect(() => {
    if (mode === 'link' && linkTourHopLe(value)) setQuery(value);
  }, [value, mode]);

  const { data, error, isLoading } = useSWR<ManualTour[]>(query ? '/mobile-appearance/tour-search?q=' + encodeURIComponent(query) : null, fetcher, { keepPreviousData: mode === 'name', shouldRetryOnError: false });
  // Hộp gợi ý tự đóng khi bấm ra ngoài, bấm Esc, bấm X, hoặc 5 giây không thao tác trong hộp.
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const hen = useRef(0);
  const dangTai = useRef(false);
  dangTai.current = isLoading;
  const henDong = useCallback(() => {
    window.clearTimeout(hen.current);
    hen.current = window.setTimeout(() => (dangTai.current ? henDong() : setOpen(false)), 5000);
  }, []);
  useEffect(() => { if (query) setOpen(true); }, [query]);
  useEffect(() => {
    if (!open) return;
    henDong();
    const ngoai = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', ngoai);
    return () => { window.clearTimeout(hen.current); document.removeEventListener('pointerdown', ngoai); };
  }, [open, henDong]);
  const moLai = () => { if (query) setOpen(true); henDong(); };
  const traCuu = () => {
    if (value.length < 2 || linkSai) return;
    setQuery(value);
  };
  const them = (t: ManualTour) => {
    if (full || tours.some((x) => x.tourKey && x.tourKey === t.tourKey)) return;
    change([...tours, { ...t, enabled: true }]);
  };
  const move = (i: number, step: number) => {
    const list = [...tours];
    [list[i], list[i + step]] = [list[i + step], list[i]];
    change(list);
  };

  return (
    <div className="flex flex-col gap-3">
      <Segmented items={MODES} value={mode} onChange={(m) => { setMode(m); setInput(''); setQuery(''); }} label="Cách thêm tour" />
      <div ref={box} className="relative" onPointerDown={() => open && henDong()} onPointerMove={() => open && henDong()} onWheel={() => open && henDong()} onKeyDown={() => open && henDong()}>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              aria-label={MODES.find((m) => m.key === mode)!.label}
              className={`${inputClass} pl-10 ${mode !== 'name' ? 'font-mono' : ''} ${linkSai ? '!border-brand' : ''}`}
              placeholder={PLACEHOLDER[mode]}
              value={input}
              autoComplete="off"
              spellCheck={false}
              disabled={full}
              onChange={(e) => { setInput(e.target.value); moLai(); }}
              onFocus={moLai}
              onClick={moLai}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); traCuu(); moLai(); } if (e.key === 'Escape') setOpen(false); }}
            />
          </div>
          {mode !== 'name' && <button type="button" className="btn btn-secondary shrink-0" disabled={full || value.length < 2 || linkSai} onClick={traCuu}>Tra cứu</button>}
        </div>
        {linkSai && <p role="alert" className="mt-1 text-xs font-medium text-brand-text">Link phải có dạng https://benthanhtourist.com/tour/ten-tour</p>}
        {full && <p className="mt-1 text-xs text-muted">Mỗi danh mục tối đa {MAX_TOURS} tour.</p>}
        {query && open && (
          <div className="mt-2 max-h-80 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-sm" onScroll={henDong} role="listbox" aria-label="Kết quả tìm tour">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-surface pl-2">
              <span className="text-xs text-muted">{data?.length ? `${data.length} tour gợi ý · tự đóng sau 5 giây không thao tác` : 'Gợi ý tour'}</span>
              <button type="button" aria-label="Đóng gợi ý" className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-fill hover:text-ink" onClick={() => setOpen(false)}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12" /></svg>
              </button>
            </div>
            {isLoading && !data && <p className="px-3 py-2 text-sm text-muted">Đang tìm trên benthanhtourist.com...</p>}
            {error && <p role="alert" className="px-3 py-2 text-sm text-brand-text">{loiCua(error)}</p>}
            {data && !data.length && !isLoading && <p className="px-3 py-2 text-sm text-muted">Không có tour khớp. {mode === 'name' ? 'Thử gõ ngắn hơn hoặc dùng mã tour.' : 'Kiểm tra lại mã hoặc link.'}</p>}
            {data?.map((t) => {
              const added = tours.some((x) => x.tourKey === t.tourKey);
              return (
                <div key={t.tourKey} role="option" aria-selected={added} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-fill">
                  {t.image ? <img src={imageUrl(t.image)} alt="" className="size-12 shrink-0 rounded-md object-cover" loading="lazy" /> : <span className="size-12 shrink-0 rounded-md bg-fill" />}
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-semibold">{t.name}</span>
                    <span className="block truncate font-mono text-xs text-muted">{t.code || 'Chưa có mã khởi hành'}</span>
                  </span>
                  <button type="button" className={added ? 'btn btn-ghost btn-sm shrink-0' : 'btn btn-secondary btn-sm shrink-0'} disabled={added || full} onClick={() => them(t)}>
                    {added ? 'Đã thêm' : 'Thêm'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold">Tour đã thêm <span className="font-normal text-muted">({tours.length}/{MAX_TOURS})</span></h4>
        {tours.some((t) => !t.enabled) && <span className="text-xs text-muted">{tours.filter((t) => !t.enabled).length} tour đang ẩn</span>}
      </div>
      {!tours.length ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-muted">Chưa thêm tour nào. Tour thêm ở đây hiện đầu danh mục trong app.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tours.map((t, i) => (
            <li key={(t.tourKey ?? t.link) + i} className={`flex items-center gap-2 rounded-lg border border-line bg-surface p-2 ${t.enabled ? '' : 'opacity-60'}`}>
              <span className="w-5 shrink-0 text-center text-xs text-muted">{i + 1}</span>
              {t.image ? <img src={imageUrl(t.image)} alt="" className="size-11 shrink-0 rounded-md object-cover" loading="lazy" /> : <span className="size-11 shrink-0 rounded-md bg-fill" />}
              <button type="button" className="min-w-0 flex-1 text-left" disabled={!t.tourKey || !onPreview} onClick={() => t.tourKey && onPreview?.(t.tourKey)} title={t.tourKey ? 'Xem trong khung iPhone' : undefined}>
                <span className="line-clamp-1 text-sm font-semibold">{t.name}</span>
                <span className="block truncate font-mono text-xs text-muted">{t.code || t.link}</span>
              </button>
              <Switch checked={t.enabled} label={`Hiện tour ${t.name}`} onChange={(v) => change(tours.map((x, k) => (k === i ? { ...x, enabled: v } : x)))} />
              <div className="flex max-sm:flex-col">
                <IconBtn label="Đưa lên" disabled={i === 0} onClick={() => move(i, -1)}><path d="m18 15-6-6-6 6" /></IconBtn>
                <IconBtn label="Đưa xuống" disabled={i === tours.length - 1} onClick={() => move(i, 1)}><path d="m6 9 6 6 6-6" /></IconBtn>
              </div>
              <IconBtn label={`Bỏ tour ${t.name}`} onClick={() => change(tours.filter((_, k) => k !== i))}><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></IconBtn>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export { IconBtn };
