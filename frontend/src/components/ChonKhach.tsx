import { useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import useSWRInfinite from 'swr/infinite';
import { AnhKhach, useThongBao } from '@/components/ui';
import { api, fetcher, loiCua } from '@/lib/api';
import { CHANNEL, CHANNEL_LIST, dinhDangSo, thoiGianTruoc } from '@/lib/labels';
import type { Channel } from '@/lib/types';

export type Khach = {
  id: string;
  channel: Channel;
  lastCustomerMessageAt: string | null;
  lastMessageAt: string;
  blockedReason: string | null;
  customer: { id: string; name: string; phone: string | null; avatarUrl: string | null };
};
type TrangKhach = { items: Khach[]; total: number; sendable: number; hasMore: boolean };
export type DatChon = Dispatch<SetStateAction<Map<string, Khach>>>;
/** Tải dần danh sách khách: mỗi lần 30 người, kéo tới cuối thì tải tiếp. */
const MOI_LAN = 30;
export const TOI_DA_KHACH = 500;
/** "Nhắn 2 ngày trước" / "Nhắn vừa xong". */
const nhanLuc = (iso: string) => { const t = thoiGianTruoc(iso); return t === 'Vừa xong' ? 'Nhắn vừa xong' : `Nhắn ${t} trước`; };
const IconTim = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="shrink-0 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);

/**
 * Chọn khách nhận (dùng cho gửi bài viết Zalo): tìm tên / SĐT, lọc kênh, "Chọn tất cả" theo bộ lọc (tối đa 500),
 * tải dần 30 khách mỗi lần (chủ dự án chốt 2026-12-01).
 */
export function ChonKhach({ chon, setChon, className = '', moTa }: { chon: Map<string, Khach>; setChon: DatChon; className?: string; moTa?: string }) {
  const idTieuDe = useId();
  const idTatCa = useId();
  const [kenh, setKenh] = useState<Channel | ''>('');
  const [go, setGo] = useState('');
  const [tim, setTim] = useState('');
  useEffect(() => {
    const h = setTimeout(() => setTim(go.trim()), 300);
    return () => clearTimeout(h);
  }, [go]);
  const qs = new URLSearchParams({ ...(kenh ? { channel: kenh } : {}), ...(tim ? { search: tim } : {}) }).toString();
  const { data: trang, error, isLoading, isValidating, size, setSize } = useSWRInfinite<TrangKhach>(
    (i, truocDo: TrangKhach | null) => (truocDo && !truocDo.hasMore ? null : `/broadcasts/recipients?${qs ? `${qs}&` : ''}skip=${i * MOI_LAN}&take=${MOI_LAN}`),
    fetcher,
    { revalidateFirstPage: false },
  );
  const ds = trang?.flatMap((t) => t.items);
  const tong = trang?.[0];
  const conNua = !!trang?.[trang.length - 1]?.hasMore;
  const dangTaiThem = isValidating && !!trang && size > trang.length;

  // Ô cuối danh sách: lọt vào khung nhìn thì tải trang tiếp theo.
  const khung = useRef<HTMLUListElement>(null);
  const cuoi = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const el = cuoi.current;
    if (!el || !conNua) return;
    const ob = new IntersectionObserver((v) => { if (v[0]?.isIntersecting && !isValidating) void setSize((n) => n + 1); }, { root: khung.current, rootMargin: '120px' });
    ob.observe(el);
    return () => ob.disconnect();
  }, [conNua, isValidating, setSize, trang?.length]);

  // "Chọn tất cả" chọn mọi khách gửi được theo bộ lọc (kể cả chưa tải tới), tối đa 500. Nhớ danh sách đã chọn để bỏ chọn đúng nhóm đó.
  const [tatCa, setTatCa] = useState<{ qs: string; ids: string[] } | null>(null);
  const [dangChonHet, setDangChonHet] = useState(false);
  const [loiChon, setLoiChon] = useState('');
  const tatCaDangHien = !!tatCa && tatCa.qs === qs && tatCa.ids.every((id) => chon.has(id));
  const doiTatCa = async () => {
    setLoiChon('');
    if (tatCaDangHien) {
      setChon((c) => { const m = new Map(c); tatCa.ids.forEach((id) => m.delete(id)); return m; });
      setTatCa(null);
      return;
    }
    setDangChonHet(true);
    try {
      const r = await api<TrangKhach>(`/broadcasts/recipients?${qs ? `${qs}&` : ''}sendable=1&skip=0&take=${TOI_DA_KHACH}`);
      setChon((c) => {
        const m = new Map(c);
        for (const k of r.items) { if (m.size >= TOI_DA_KHACH) break; m.set(k.id, k); }
        return m;
      });
      setTatCa({ qs, ids: r.items.map((k) => k.id) });
    } catch (e) {
      setLoiChon(loiCua(e));
    } finally {
      setDangChonHet(false);
    }
  };
  const [hopTB, thongBao] = useThongBao();
  const doiMot = (k: Khach) => {
    if (!chon.has(k.id) && chon.size >= TOI_DA_KHACH) {
      thongBao(`Đã đủ ${TOI_DA_KHACH} khách`, `Mỗi lần gửi tối đa ${TOI_DA_KHACH} khách. Gửi xong lần này rồi chọn tiếp những khách còn lại nhé.`);
      return;
    }
    setChon((c) => {
      const m = new Map(c);
      if (m.has(k.id)) m.delete(k.id);
      else m.set(k.id, k);
      return m;
    });
  };

  return (
    <section aria-labelledby={idTieuDe} className={`min-w-0 rounded-xl border border-line bg-surface ${className}`}>
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <div className="mr-auto min-w-0">
          <h3 id={idTieuDe} className="text-base font-semibold">Gửi cho khách</h3>
          <p className="text-sm text-muted">{moTa ?? `Tick khách để gửi, tối đa ${TOI_DA_KHACH} khách mỗi lần.`}</p>
        </div>
        <label className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-field bg-surface px-3 sm:w-72">
          <IconTim />
          <input value={go} onChange={(e) => setGo(e.target.value)} placeholder="Tìm tên hoặc số điện thoại" aria-label="Tìm khách" className="min-w-0 flex-1 bg-transparent text-sm" />
        </label>
        <div role="group" aria-label="Lọc theo nền tảng" className="seg overflow-x-auto max-sm:w-full">
          {(['', ...CHANNEL_LIST] as (Channel | '')[]).map((k) => (
            <button
              key={k || 'all'}
              type="button"
              aria-pressed={kenh === k}
              onClick={() => setKenh(k)}
              className="flex-auto"
            >
              {k ? CHANNEL[k].short : 'Tất cả'}
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-h-12 items-center gap-3 border-b border-line px-4">
        <input id={idTatCa} type="checkbox" checked={tatCaDangHien} disabled={!tong?.sendable || dangChonHet} onChange={() => void doiTatCa()} className="size-[18px] accent-[var(--color-brand-button)]" />
        <label htmlFor={idTatCa} className="flex-1 text-sm">
          {dangChonHet ? 'Đang chọn...' : `Chọn tất cả${tong ? ` (${Math.min(tong.sendable, TOI_DA_KHACH).toLocaleString('vi-VN')}${tong.sendable > TOI_DA_KHACH ? ` đầu tiên / ${tong.sendable.toLocaleString('vi-VN')}` : ''})` : ''}`}
          {loiChon && <span className="ml-2 text-brand-text">{loiChon}</span>}
        </label>
        <span className="text-sm text-muted">Đã chọn <strong className="text-ink">{chon.size}</strong></span>
        {chon.size > 0 && <button type="button" onClick={() => { setChon(new Map()); setTatCa(null); }} className="btn btn-ghost btn-sm">Bỏ chọn</button>}
      </div>
      <ul ref={khung} className="grid max-h-[26rem] overflow-y-auto md:grid-cols-2 2xl:grid-cols-3" aria-label="Danh sách khách">
        {isLoading && <li role="status" className="col-span-full p-6 text-center text-sm text-muted">Đang tải danh sách khách...</li>}
        {error && <li role="alert" className="col-span-full p-6 text-center text-sm text-brand-text">Không tải được danh sách khách.</li>}
        {ds?.length === 0 && <li className="col-span-full p-8 text-center text-sm text-muted">Không có khách nào khớp bộ lọc.</li>}
        {ds?.map((k) => {
          const da = chon.has(k.id);
          const khoa = !!k.blockedReason;
          return (
            <li key={k.id} className="min-w-0 border-b border-line-soft">
              <label className={`flex min-h-14 items-center gap-3 px-4 py-2 ${khoa ? 'cursor-not-allowed opacity-55' : 'cursor-pointer hover:bg-fill'} ${da ? 'bg-brand-faint' : ''}`}>
                <input type="checkbox" checked={da} disabled={khoa} onChange={() => doiMot(k)} className="size-[18px] shrink-0 accent-[var(--color-brand-button)]" aria-label={`Chọn ${k.customer.name}`} />
                <AnhKhach ten={k.customer.name} anh={k.customer.avatarUrl} className="grid size-9 shrink-0 place-items-center rounded-full bg-neutral-soft text-sm font-semibold text-neutral-ink" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{k.customer.name}</span>
                  <span className="block truncate text-xs text-muted">{khoa ? k.blockedReason : dinhDangSo(k.customer.phone)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className={`rounded-md px-1.5 py-px text-[0.6875rem] font-semibold ${CHANNEL[k.channel].className}`}>{CHANNEL[k.channel].short}</span>
                  {k.lastCustomerMessageAt && <span className="text-[0.6875rem] text-muted">{nhanLuc(k.lastCustomerMessageAt)}</span>}
                </span>
              </label>
            </li>
          );
        })}
        {conNua && (
          <li ref={cuoi} className="col-span-full flex min-h-14 items-center justify-center p-2">
            {dangTaiThem ? (
              <span role="status" className="text-sm text-muted">Đang tải thêm khách...</span>
            ) : (
              <button type="button" onClick={() => void setSize(size + 1)} className="btn btn-ghost btn-sm">Tải thêm khách</button>
            )}
          </li>
        )}
        {!!ds?.length && !conNua && tong && tong.total > MOI_LAN && <li className="col-span-full p-3 text-center text-xs text-muted">Đã hiện hết {tong.total.toLocaleString('vi-VN')} khách.</li>}
      </ul>
      {tong && <p className="border-t border-line px-4 py-2 text-xs text-muted">Đang hiện {ds?.length ?? 0} / {tong.total.toLocaleString('vi-VN')} khách. Kéo xuống cuối danh sách để tải thêm.</p>}
      {hopTB}
    </section>
  );
}
