import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSWRConfig } from 'swr';
import { Dialog } from '@/components/ui';
import { loiCua, post } from '@/lib/api';
import { CHANNEL } from '@/lib/labels';
import type { Channel } from '@/lib/types';

/**
 * Gửi bài viết cho khách có 10 giây để thu hồi (chủ dự án yêu cầu 2026-12-08): bấm Gửi thì chưa gọi máy chủ ngay, góc dưới bên phải
 * hiện thông báo đếm lùi. Bấm vào thông báo xem bài và khách sẽ nhận; bấm X để thu hồi. Hết 10 giây mới gửi thật, khi đó không thu hồi được
 * (Zalo, Facebook không có API thu hồi tin).
 *
 * Việc chờ nằm ở trình duyệt: đóng hoặc tải lại trang trong 10 giây thì lần gửi bị huỷ (trình duyệt hỏi lại trước khi đóng).
 */
export const GIAY_THU_HOI = 10;

export type ViecGui = {
  bai: { id: string; title: string; link: string; thumb: string | null }[];
  khach: { id: string; ten: string; kenh: Channel }[];
  /** Thân yêu cầu `POST /broadcasts/articles/send`. */
  body: Record<string, unknown>;
  cachGui: string;
  onXong?: () => void;
};
type Viec = ViecGui & { ma: number; hetLuc: number; trangThai: 'cho' | 'dang' | 'xong' | 'loi'; loi?: string };

const Ctx = createContext<(v: ViecGui) => void>(() => undefined);
export const useHenGui = () => useContext(Ctx);

export function HenGuiProvider({ children }: { children: ReactNode }) {
  const [ds, setDs] = useState<Viec[]>([]);
  const [bayGio, setBayGio] = useState(() => Date.now());
  const [xem, setXem] = useState<number | null>(null);
  const ma = useRef(0);
  const daGui = useRef(new Set<number>());
  const { mutate } = useSWRConfig();

  const hen = useCallback((v: ViecGui) => {
    ma.current += 1;
    setDs((d) => [...d, { ...v, ma: ma.current, hetLuc: Date.now() + GIAY_THU_HOI * 1000, trangThai: 'cho' }]);
    setBayGio(Date.now());
  }, []);
  const doi = (m: number, sua: Partial<Viec>) => setDs((d) => d.map((x) => (x.ma === m ? { ...x, ...sua } : x)));
  const bo = (m: number) => { setDs((d) => d.filter((x) => x.ma !== m)); setXem((x) => (x === m ? null : x)); };

  const coViec = ds.some((x) => x.trangThai === 'cho' || x.trangThai === 'dang');
  useEffect(() => {
    if (!coViec) return;
    const h = setInterval(() => setBayGio(Date.now()), 200);
    const truocKhiDong = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', truocKhiDong);
    return () => { clearInterval(h); window.removeEventListener('beforeunload', truocKhiDong); };
  }, [coViec]);

  // Hết giờ thì gửi thật. Đánh dấu "đang" trước để không gửi 2 lần.
  useEffect(() => {
    for (const v of ds) {
      if (v.trangThai !== 'cho' || v.hetLuc > bayGio || daGui.current.has(v.ma)) continue;
      daGui.current.add(v.ma);
      doi(v.ma, { trangThai: 'dang' });
      void post('/broadcasts/articles/send', v.body)
        .then(() => {
          doi(v.ma, { trangThai: 'xong' });
          void mutate('/broadcasts');
          v.onXong?.();
          setTimeout(() => bo(v.ma), 5000);
        })
        .catch((e: unknown) => doi(v.ma, { trangThai: 'loi', loi: loiCua(e) }));
    }
  }, [bayGio, ds, mutate]);

  // Thông báo nằm ở lớp trên cùng (popover) để không bị hộp thoại đang mở che mất.
  const khung = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = khung.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el?.showPopover) return;
    try {
      if (ds.length) { el.hidePopover?.(); el.showPopover(); } else el.hidePopover?.();
    } catch { /* trình duyệt cũ: vẫn hiện như khung cố định */ }
  }, [ds.length]);

  const dangXem = ds.find((x) => x.ma === xem);
  return (
    <Ctx.Provider value={hen}>
      {children}
      <div
        ref={khung}
        popover="manual"
        aria-live="polite"
        className="fixed bottom-4 left-auto right-4 top-auto m-0 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 overflow-visible border-0 bg-transparent p-0 max-sm:bottom-20"
      >
        {ds.map((v) => {
          const giay = Math.max(0, Math.ceil((v.hetLuc - bayGio) / 1000));
          const soTin = `${v.bai.length} bài cho ${v.khach.length === 1 ? v.khach[0].ten : `${v.khach.length} khách`}`;
          return (
            <div key={v.ma} className="flex items-stretch overflow-hidden rounded-xl border border-line bg-surface text-ink shadow-lg">
              <button type="button" onClick={() => setXem(v.ma)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left hover:bg-fill">
                {v.trangThai === 'cho' ? (
                  <span aria-hidden="true" className="relative grid size-10 shrink-0 place-items-center">
                    <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
                      <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-line)" strokeWidth="3" />
                      <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-brand-button)" strokeWidth="3" strokeDasharray={94.25} strokeDashoffset={94.25 * (1 - Math.max(0, v.hetLuc - bayGio) / (GIAY_THU_HOI * 1000))} />
                    </svg>
                    <span className="text-sm font-semibold tabular-nums">{giay}s</span>
                  </span>
                ) : (
                  <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold ${v.trangThai === 'loi' ? 'bg-brand-faint text-brand-text' : 'bg-green-soft text-green-ink'}`}>
                    {v.trangThai === 'loi' ? '!' : v.trangThai === 'dang' ? '...' : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m5 12 5 5 9-10" /></svg>}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {v.trangThai === 'cho' ? `Sẽ gửi ${soTin} sau ${giay} giây` : v.trangThai === 'dang' ? `Đang gửi ${soTin}` : v.trangThai === 'xong' ? `Đã bắt đầu gửi ${soTin}` : `Chưa gửi được ${soTin}`}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {v.trangThai === 'cho' ? 'Bấm để xem. Bấm X để thu hồi.' : v.trangThai === 'loi' ? v.loi : v.trangThai === 'xong' ? 'Kết quả từng khách ở tab Lịch sử gửi.' : 'Không thu hồi được nữa.'}
                  </span>
                </span>
              </button>
              {(v.trangThai === 'cho' || v.trangThai === 'xong' || v.trangThai === 'loi') && (
                <button type="button" onClick={() => bo(v.ma)} aria-label={v.trangThai === 'cho' ? 'Thu hồi, không gửi nữa' : 'Đóng thông báo'} title={v.trangThai === 'cho' ? 'Thu hồi' : 'Đóng'} className="grid w-12 shrink-0 place-items-center border-l border-line hover:bg-fill">
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M6 18 18 6" /></svg>
                </button>
              )}
            </div>
          );
        })}
      </div>
      {dangXem && (
        <Dialog title={dangXem.trangThai === 'cho' ? `Sẽ gửi sau ${Math.max(0, Math.ceil((dangXem.hetLuc - bayGio) / 1000))} giây` : 'Lần gửi bài viết'} onClose={() => setXem(null)}>
          <div className="flex flex-col gap-4">
            <section>
              <h3 className="mb-2 text-sm font-semibold">{dangXem.bai.length} bài viết · {dangXem.cachGui}</h3>
              <ul className="flex flex-col gap-2">
                {dangXem.bai.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 rounded-lg border border-line p-2">
                    <span className="size-12 shrink-0 overflow-hidden rounded-md bg-fill">{b.thumb && <img src={b.thumb} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />}</span>
                    <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium">{b.title || '(Không có tiêu đề)'}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-2 text-sm font-semibold">{dangXem.khach.length} khách nhận</h3>
              <ul className="max-h-60 divide-y divide-line-soft overflow-y-auto rounded-lg border border-line">
                {dangXem.khach.map((k) => (
                  <li key={k.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{k.ten}</span>
                    <span className={`shrink-0 rounded-md px-1.5 py-px text-[0.6875rem] font-semibold ${CHANNEL[k.kenh].className}`}>{CHANNEL[k.kenh].short}</span>
                  </li>
                ))}
              </ul>
            </section>
            {dangXem.trangThai === 'loi' && <p role="alert" className="text-sm text-brand-text">{dangXem.loi}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setXem(null)} className="btn btn-secondary">Đóng</button>
              {dangXem.trangThai === 'cho' && <button type="button" onClick={() => bo(dangXem.ma)} className="btn btn-danger">Thu hồi, không gửi</button>}
            </div>
          </div>
        </Dialog>
      )}
    </Ctx.Provider>
  );
}
