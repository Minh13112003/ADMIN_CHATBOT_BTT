import { useEffect, useState } from 'react';
import useSWRInfinite from 'swr/infinite';
import useSWR from 'swr';
import { Modal } from '@/components/ui';
import { fetcher, loiCua } from '@/lib/api';

export type BaiViet = {
  id: string;
  type: 'normal' | 'video';
  title: string;
  hidden: boolean;
  views: number;
  shares: number;
  createdAt: string | null;
  updatedAt: string | null;
  thumb: string | null;
  link: string | null;
};
type Trang = { total: number; items: BaiViet[] };

export const MOI_LAN = 20;
export const ngay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
export const so = (n: number) => n.toLocaleString('vi-VN');

type ChiTiet = {
  id: string;
  title: string;
  author: string;
  description: string;
  cover: string | null;
  body: ({ type: 'text'; content: string } | { type: 'image'; url: string; caption: string } | { type: 'video'; url: string; thumb: string | null })[];
};

/** Kéo xuống gần cuối danh sách thì tự tải trang tiếp (nút "Tải thêm" vẫn còn để bấm tay). */
function useTuTaiThem(can: boolean, taiThem: () => void) {
  const [phan, setPhan] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!phan || !can) return;
    const ob = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) taiThem(); }, { rootMargin: '200px' });
    ob.observe(phan);
    return () => ob.disconnect();
  }, [phan, can, taiThem]);
  return setPhan;
}

/** Xem nội dung bài ngay trong trang (hộp có nền mờ). Gửi link cho khách làm ở hội thoại: menu ⋯, "Tìm bài viết Zalo". */
export function XemBaiViet({ bai, onClose }: { bai: BaiViet; onClose: () => void }) {
  const { data, error, isLoading, mutate } = useSWR<ChiTiet>(`/broadcasts/articles/${encodeURIComponent(bai.id)}`, fetcher, { revalidateOnFocus: false });
  const meta = [bai.createdAt ? `Đăng ${ngay(bai.createdAt)}` : '', `${so(bai.views)} lượt xem`, `${so(bai.shares)} lượt chia sẻ`, data?.author ? `Tác giả: ${data.author}` : ''].filter(Boolean).join(' · ');
  const bia = data?.cover ?? bai.thumb;
  return (
    <Modal
      title="Xem bài viết"
      onClose={onClose}
      width={720}
      footer={
        <div className="flex w-full flex-wrap items-center gap-3">
          <p className="min-w-56 flex-1 text-[0.8125rem] leading-snug text-muted">
            Muốn gửi link bài này cho khách: vào hội thoại với khách, mở menu <span aria-label="ba chấm" className="mx-0.5 inline-grid h-6 min-w-8 place-items-center rounded-md border border-field bg-surface px-1 align-middle text-sm font-semibold leading-none text-ink">⋯</span> ở góc khung chat, rồi chọn <strong className="text-ink">Tìm bài viết Zalo</strong>.
          </p>
          {bai.link && <a href={bai.link} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline">Mở trên Zalo</a>}
        </div>
      }
    >
      {bia && <img src={bia} alt="" referrerPolicy="no-referrer" className="mb-4 aspect-[16/9] w-full rounded-lg border border-line object-cover" />}
      <h3 className="text-xl font-semibold leading-snug">{data?.title || bai.title || '(Không có tiêu đề)'}</h3>
      <p className="mt-1 text-xs text-muted">{meta}</p>
      {isLoading && (
        <div role="status" aria-label="Đang tải nội dung bài" className="mt-4 flex flex-col gap-2">
          {[100, 90, 95, 70].map((w) => <div key={w} className="h-4 animate-pulse rounded bg-fill" style={{ width: `${w}%` }} />)}
        </div>
      )}
      {!!error && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-alert-line bg-brand-faint px-4 py-3 text-sm text-brand-text">
          <span className="min-w-0 flex-1">Không tải được nội dung bài: {loiCua(error)}</span>
          <button type="button" onClick={() => void mutate()} className="btn btn-ghost btn-sm">Thử lại</button>
        </div>
      )}
      {data && (
        <div className="mt-4 flex flex-col gap-3 text-[0.9375rem] leading-relaxed">
          {data.description && <p className="font-semibold">{data.description}</p>}
          {data.body.map((k, i) =>
            k.type === 'text' ? (
              <p key={i} className="whitespace-pre-line break-words">{k.content}</p>
            ) : k.type === 'image' ? (
              <figure key={i} className="flex flex-col gap-1">
                <img src={k.url} alt={k.caption} loading="lazy" referrerPolicy="no-referrer" className="w-full rounded-lg border border-line" />
                {k.caption && <figcaption className="text-center text-xs text-muted">{k.caption}</figcaption>}
              </figure>
            ) : (
              <video key={i} src={k.url} poster={k.thumb ?? undefined} controls preload="none" className="w-full rounded-lg border border-line" />
            ),
          )}
          {data.body.length === 0 && !data.description && <p className="text-sm text-muted">Bài này chưa có nội dung hiển thị. Bấm "Mở trên Zalo" để xem.</p>}
        </div>
      )}
    </Modal>
  );
}

/** Bài viết đã đăng trên Zalo OA (2026-12-07): chỉ xem, không soạn hay đăng bài (đăng bài là công khai cho mọi người theo dõi OA). */
export default function BaiVietZalo() {
  const [dangXem, setDangXem] = useState<BaiViet | null>(null);
  const [loai, setLoai] = useState<'normal' | 'video'>('normal');
  const [tim, setTim] = useState('');
  const { data, error, isLoading, isValidating, size, setSize, mutate } = useSWRInfinite<Trang>(
    (i, truoc: Trang | null) => (truoc && truoc.items.length < MOI_LAN ? null : `/broadcasts/articles?type=${loai}&skip=${i * MOI_LAN}&take=${MOI_LAN}`),
    fetcher,
    { revalidateFirstPage: false, revalidateOnFocus: false },
  );
  const tong = data?.[0]?.total ?? 0;
  const tatCa = data?.flatMap((t) => t.items) ?? [];
  const t = tim.trim().toLowerCase();
  const ds = t ? tatCa.filter((b) => b.title.toLowerCase().includes(t)) : tatCa;
  const conNua = !!data && tatCa.length < tong && (data[data.length - 1]?.items.length ?? 0) >= MOI_LAN;
  const dangTaiThem = isValidating && !!data && size > data.length;
  const ganCuoi = useTuTaiThem(conNua && !dangTaiThem && !error, () => void setSize(size + 1));

  return (
    <section aria-label="Bài viết Zalo" className="flex flex-col gap-4 px-6 py-5 max-sm:px-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-field bg-surface px-3 sm:w-80">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="shrink-0 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm theo tiêu đề bài viết" aria-label="Tìm bài viết" className="min-w-0 flex-1 bg-transparent text-sm" />
        </label>
        <div role="group" aria-label="Loại bài viết" className="seg">
          {([['normal', 'Bài viết'], ['video', 'Video']] as const).map(([k, ten]) => (
            <button key={k} type="button" aria-pressed={loai === k} onClick={() => { setLoai(k); setTim(''); }}>{ten}</button>
          ))}
        </div>
        <button type="button" onClick={() => void mutate()} disabled={isValidating} className="btn btn-ghost btn-sm ml-auto">
          {isValidating && !dangTaiThem ? 'Đang tải...' : 'Làm mới'}
        </button>
      </div>

      {isLoading && (
        <ul aria-label="Đang tải bài viết" role="status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="overflow-hidden rounded-xl border border-line bg-surface">
              <div className="aspect-[16/9] animate-pulse bg-fill" />
              <div className="flex flex-col gap-2 p-4"><div className="h-4 w-4/5 animate-pulse rounded bg-fill" /><div className="h-3 w-2/5 animate-pulse rounded bg-fill" /></div>
            </li>
          ))}
        </ul>
      )}
      {!!error && !data && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-alert-line bg-brand-faint px-4 py-3 text-sm text-brand-text">
          <span className="min-w-0 flex-1">Không tải được bài viết từ Zalo: {loiCua(error)}. Kiểm tra kết nối Zalo ở trang Kênh kết nối.</span>
          <button type="button" onClick={() => void mutate()} className="btn btn-ghost btn-sm">Thử lại</button>
        </div>
      )}
      {data && tatCa.length === 0 && (
        <p className="rounded-xl border border-dashed border-field px-4 py-12 text-center text-sm text-muted">
          Chưa có {loai === 'video' ? 'video' : 'bài viết'} nào trên Zalo OA.<span className="mt-1 block text-xs">Bài đăng trên Zalo OA sẽ hiện ở đây.</span>
        </p>
      )}
      {data && tatCa.length > 0 && ds.length === 0 && <p className="py-8 text-center text-sm text-muted">Không có bài nào khớp trong các bài đã tải. Bấm "Tải thêm" để tìm tiếp.</p>}

      {ds.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {ds.map((b) => (
            <li key={b.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
              <div className="relative aspect-[16/9] w-full border-b border-line bg-fill">
                {b.thumb && <img src={b.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}
                <span className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-xs font-semibold ${b.hidden ? 'bg-neutral-soft text-neutral-ink' : 'bg-green-soft text-green-ink'}`}>{b.hidden ? 'Đã ẩn' : 'Đang hiển thị'}</span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <p className="line-clamp-2 break-words font-semibold leading-snug">{b.title || '(Không có tiêu đề)'}</p>
                <p className="mt-auto pt-1 text-xs text-muted">
                  {[b.createdAt ? `Đăng ${ngay(b.createdAt)}` : '', `${so(b.views)} lượt xem`, `${so(b.shares)} lượt chia sẻ`].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="flex items-center gap-2 border-t border-line px-4 py-3">
                <button type="button" onClick={() => setDangXem(b)} className="btn btn-primary btn-sm flex-1">Xem bài viết</button>
                {b.link && <a href={b.link} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">Mở trên Zalo</a>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {data && tatCa.length > 0 && (
        <div className="flex flex-col items-center gap-2 pt-1">
          {conNua && <span ref={ganCuoi} aria-hidden="true" />}
          {conNua && <button type="button" disabled={dangTaiThem} onClick={() => void setSize(size + 1)} className="btn btn-ghost">{dangTaiThem ? 'Đang tải thêm...' : 'Tải thêm bài viết'}</button>}
          <p className="text-xs text-muted">Đang hiện {so(tatCa.length)} / {so(tong)} {loai === 'video' ? 'video' : 'bài viết'}</p>
        </div>
      )}
      {dangXem && <XemBaiViet bai={dangXem} onClose={() => setDangXem(null)} />}
    </section>
  );
}

/**
 * Hộp "Tìm bài viết Zalo" trong hội thoại (menu ⋯): sale gõ tên bài, bấm "Sao chép link" thì link được chép
 * và chèn vào ô soạn tin để sale kiểm tra rồi tự bấm Gửi (không tự gửi để tránh gửi nhầm).
 */
export function TimBaiVietDialog({ onClose, onChon }: { onClose: () => void; onChon: (link: string) => void }) {
  const [tim, setTim] = useState('');
  const [daChep, setDaChep] = useState('');
  const { data, error, isLoading, isValidating, size, setSize, mutate } = useSWRInfinite<Trang>(
    (i, truoc: Trang | null) => (truoc && truoc.items.length < MOI_LAN ? null : `/broadcasts/articles?type=normal&skip=${i * MOI_LAN}&take=${MOI_LAN}`),
    fetcher,
    { revalidateFirstPage: false, revalidateOnFocus: false },
  );
  const tong = data?.[0]?.total ?? 0;
  const tatCa = (data?.flatMap((t) => t.items) ?? []).filter((b) => !b.hidden);
  const t = tim.trim().toLowerCase();
  const ds = t ? tatCa.filter((b) => b.title.toLowerCase().includes(t)) : tatCa;
  const conNua = !!data && (data.flatMap((x) => x.items).length < tong) && (data[data.length - 1]?.items.length ?? 0) >= MOI_LAN;
  const dangTaiThem = isValidating && !!data && size > data.length;
  const ganCuoi = useTuTaiThem(conNua && !dangTaiThem && !error, () => void setSize(size + 1));

  const chep = (b: BaiViet) => {
    if (!b.link) return;
    void navigator.clipboard?.writeText(b.link).catch(() => undefined);
    setDaChep(b.id);
    onChon(b.link);
  };

  return (
    <Modal title="Tìm bài viết Zalo" subtitle="Gõ tên bài, bấm Sao chép link để chèn link vào ô soạn tin." onClose={onClose} width={620}>
      <label className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-field bg-surface px-3">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="shrink-0 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input autoFocus value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Nhập tên bài viết" aria-label="Tên bài viết" className="min-w-0 flex-1 bg-transparent text-sm" />
      </label>
      {isLoading && <p role="status" className="py-8 text-center text-sm text-muted">Đang tải bài viết...</p>}
      {!!error && !data && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-alert-line bg-brand-faint px-4 py-3 text-sm text-brand-text">
          <span className="min-w-0 flex-1">Không tải được bài viết: {loiCua(error)}</span>
          <button type="button" onClick={() => void mutate()} className="btn btn-ghost btn-sm">Thử lại</button>
        </div>
      )}
      {data && ds.length === 0 && <p className="py-8 text-center text-sm text-muted">{t ? 'Không có bài nào khớp trong các bài đã tải.' : 'Chưa có bài viết nào đang hiển thị trên Zalo OA.'}</p>}
      {ds.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {ds.map((b) => (
            <li key={b.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2.5">
              <div className="size-14 shrink-0 overflow-hidden rounded-md border border-line bg-fill">
                {b.thumb && <img src={b.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words text-sm font-semibold leading-snug">{b.title || '(Không có tiêu đề)'}</p>
                <p className="mt-0.5 text-xs text-muted">{[b.createdAt ? `Đăng ${ngay(b.createdAt)}` : '', `${so(b.views)} lượt xem`].filter(Boolean).join(' · ')}</p>
              </div>
              <button type="button" disabled={!b.link} onClick={() => chep(b)} className={`btn btn-sm shrink-0 ${daChep === b.id ? 'btn-secondary' : 'btn-primary'}`} title={b.link ? undefined : 'Bài này chưa có link'}>
                {daChep === b.id ? 'Đã chèn' : 'Sao chép link'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {conNua && <div className="flex justify-center pt-3"><span ref={ganCuoi} aria-hidden="true" /><button type="button" disabled={dangTaiThem} onClick={() => void setSize(size + 1)} className="btn btn-ghost">{dangTaiThem ? 'Đang tải thêm...' : 'Tải thêm bài viết'}</button></div>}
    </Modal>
  );
}
