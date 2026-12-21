import { useEffect, useRef, useState } from 'react';
import useSWRInfinite from 'swr/infinite';
import useSWR from 'swr';
import { GuiBaiModal, GuiBaiPanel, SO_BAI_TOI_DA, type BaiChon, type KhachMot } from '@/components/GuiBaiViet';
import SoanBaiViet from '@/components/SoanBaiViet';
import { Modal, useThongBao } from '@/components/ui';
import { del, fetcher, loiCua } from '@/lib/api';

export type BaiViet = {
  id: string;
  type: 'normal' | 'video';
  title: string;
  hidden: boolean;
  views: number;
  shares: number;
  likes: number | null;
  comments: number | null;
  createdAt: string | null;
  updatedAt: string | null;
  thumb: string | null;
  link: string | null;
};
type Trang = { total: number; items: BaiViet[] };

export const MOI_LAN = 20;
export const ngay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }) : '');
export const so = (n: number) => n.toLocaleString('vi-VN');
const soHoacGach = (n: number | null) => (n == null ? '–' : so(n));
const baiChon = (b: BaiViet): BaiChon => ({ id: b.id, title: b.title, link: b.link ?? '', thumb: b.thumb });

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

/**
 * Mã QR mở bài trên Zalo, giống khung "Quét để xem trên Zalo" của trang Quản lý OA. Tạo ngay trên máy từ link bài,
 * không gửi link đi đâu. Chỉ hiện ở màn hình rộng (quét bằng điện thoại khi đang xem trên máy tính).
 */
function MaQrBai({ link }: { link: string }) {
  const [anh, setAnh] = useState<string | null>(null);
  const [loi, setLoi] = useState(false);
  useEffect(() => {
    let con = true;
    setAnh(null);
    setLoi(false);
    import('qrcode')
      .then((q) => q.toDataURL(link, { margin: 1, width: 360, errorCorrectionLevel: 'M' }))
      .then((u) => { if (con) setAnh(u); })
      .catch(() => { if (con) setLoi(true); });
    return () => { con = false; };
  }, [link]);
  return (
    <aside aria-label="Mã QR của bài" className="hidden shrink-0 lg:sticky lg:top-0 lg:block lg:w-56">
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface p-5 text-center shadow-sm">
        <p className="text-sm text-muted">Quét để xem trên Zalo</p>
        {anh && <img src={anh} alt="Mã QR mở bài viết trên Zalo" className="size-40 rounded bg-white p-1" />}
        {!anh && !loi && <div role="status" aria-label="Đang tạo mã QR" className="size-40 animate-pulse rounded bg-fill" />}
        {loi && <p className="text-xs text-muted">Không tạo được mã QR. Bấm "Mở trên Zalo" để xem.</p>}
      </div>
    </aside>
  );
}

/**
 * Xem nội dung bài ngay trong trang (hộp có nền mờ). Ưu tiên nội dung: đọc hết bài trước, kéo xuống cuối là phần
 * "Gửi bài này cho khách" (một bài cho nhiều khách). Bài đang chờ duyệt (chưa có link) chỉ xem.
 */
export function XemBaiViet({ bai, onClose }: { bai: BaiViet; onClose: () => void }) {
  const { data, error, isLoading, mutate } = useSWR<ChiTiet>(`/broadcasts/articles/${encodeURIComponent(bai.id)}`, fetcher, { revalidateOnFocus: false });
  const meta = [bai.createdAt ? `Đăng ${ngay(bai.createdAt)}` : '', `${so(bai.views)} lượt xem`, `${so(bai.shares)} lượt chia sẻ`, data?.author ? `Tác giả: ${data.author}` : ''].filter(Boolean).join(' · ');
  const bia = data?.cover ?? bai.thumb;
  const phanGui = useRef<HTMLElement>(null);
  const [san, setSan] = useState<{ moXemLai: () => void; soKhach: number } | null>(null);
  const [hopTB, thongBao] = useThongBao();
  const guiBai = () => {
    if (san && san.soKhach > 0) return san.moXemLai();
    phanGui.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    thongBao('Chưa chọn khách', 'Bạn tick ít nhất một khách ở mục "Gửi bài này cho khách" bên dưới, rồi bấm gửi lại nhé.');
  };
  return (
    <Modal
      title="Xem bài viết"
      onClose={onClose}
      width={880}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-3">
          {!bai.link && <p className="min-w-56 flex-1 text-[0.8125rem] text-muted">Bài đang chờ Zalo duyệt, chưa có link nên chưa gửi cho khách được.</p>}
          {bai.link && <a href={bai.link} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">Mở trên Zalo</a>}
          {bai.link && <button type="button" onClick={guiBai} className="btn btn-primary">Gửi bài này cho khách</button>}
        </div>
      }
    >
      <div className="lg:flex lg:items-start lg:gap-6">
      <div className="min-w-0 flex-1">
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
      </div>
      {bai.link && <MaQrBai link={bai.link} />}
      </div>
      {bai.link && (
        <section ref={phanGui} aria-labelledby="gui-bai-nay" className="mt-8 scroll-mt-2 border-t border-line pt-5">
          <h3 id="gui-bai-nay" className="text-lg font-semibold">Gửi bài này cho khách</h3>
          <p className="mb-4 text-sm text-muted">Chọn một hoặc nhiều khách (có Chọn tất cả). Bấm gửi xong vẫn có 10 giây để thu hồi.</p>
          <GuiBaiPanel bai={[baiChon(bai)]} onDaHen={onClose} onSan={setSan} />
        </section>
      )}
      {hopTB}
    </Modal>
  );
}

const IconTim = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="shrink-0 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);

/**
 * Bài viết trên Zalo OA (2026-12-07, làm lại 2026-12-08 theo bản thử chủ dự án duyệt). Xem, gửi cho khách và soạn bài mới (2026-12-09, nút Soạn bài viết, bài tạo ra luôn ở trạng thái ẩn).
 * - `chinh-thuc`: bài đã duyệt (có link). Bình thường là thẻ; bấm "Gửi đồng loạt" thì thành bảng có ô tick để chọn nhiều bài gửi cho nhiều khách.
 * - `tam-thoi`: bài chưa có link (soạn dở / chờ Zalo duyệt), chỉ xem. Duyệt xong có link thì tự sang tab Bài viết Zalo.
 *   Chưa kiểm chứng Zalo có trả bài chưa duyệt trong danh sách không; nếu không thì tab này luôn trống.
 */
export default function BaiVietZalo({ loc = 'chinh-thuc' }: { loc?: 'chinh-thuc' | 'tam-thoi' }) {
  const tamThoi = loc === 'tam-thoi';
  const [dangXem, setDangXem] = useState<BaiViet | null>(null);
  const [loai, setLoai] = useState<'normal' | 'video'>('normal');
  const [tim, setTim] = useState('');
  const [nhieu, setNhieu] = useState(false);
  const [chon, setChon] = useState<Map<string, BaiViet>>(new Map());
  const [guiNhieu, setGuiNhieu] = useState(false);
  const [soan, setSoan] = useState(false);
  const [sua, setSua] = useState<BaiViet | null>(null);
  const [kieuHien, setKieuHien] = useState<'the' | 'bang'>('the');
  const [xoa, setXoa] = useState<BaiViet | null>(null);
  const [dangXoa, setDangXoa] = useState(false);
  const [loiXoa, setLoiXoa] = useState('');
  const { data: me } = useSWR<{ role: string }>('/auth/me', fetcher);
  const duocXoa = me?.role === 'ADMIN' || me?.role === 'DEPT_ADMIN';
  const { data, error, isLoading, isValidating, size, setSize, mutate } = useSWRInfinite<Trang>(
    (i, truoc: Trang | null) => (truoc && truoc.items.length < MOI_LAN ? null : `/broadcasts/articles?type=${loai}&skip=${i * MOI_LAN}&take=${MOI_LAN}`),
    fetcher,
    { revalidateFirstPage: false, revalidateOnFocus: false },
  );
  const tong = data?.[0]?.total ?? 0;
  const daTai = data?.flatMap((t) => t.items) ?? [];
  const tatCa = daTai.filter((b) => (tamThoi ? !b.link : !!b.link));
  const t = tim.trim().toLowerCase();
  const ds = t ? tatCa.filter((b) => b.title.toLowerCase().includes(t)) : tatCa;
  const conNua = !!data && daTai.length < tong && (data[data.length - 1]?.items.length ?? 0) >= MOI_LAN;
  const dangTaiThem = isValidating && !!data && size > data.length;
  const ganCuoi = useTuTaiThem(conNua && !dangTaiThem && !error, () => void setSize(size + 1));
  const kieuBai = loai === 'video' ? 'video' : 'bài viết';

  const [hopTB, thongBao] = useThongBao();
  const doiMot = (b: BaiViet) => {
    if (!chon.has(b.id) && chon.size >= SO_BAI_TOI_DA) { thongBao(`Đã đủ ${SO_BAI_TOI_DA} bài`, `Mỗi lần gửi tối đa ${SO_BAI_TOI_DA} bài. Bỏ tick một bài khác nếu muốn chọn bài này.`); return; }
    setChon((c) => {
      const m = new Map(c);
      if (m.has(b.id)) m.delete(b.id);
      else m.set(b.id, b);
      return m;
    });
  };
  const hetHien = ds.length > 0 && ds.slice(0, SO_BAI_TOI_DA).every((b) => chon.has(b.id));
  const doiHet = () => {
    if (!hetHien && ds.filter((b) => !chon.has(b.id)).length > SO_BAI_TOI_DA - chon.size) thongBao(`Chỉ chọn được ${SO_BAI_TOI_DA} bài`, `Mỗi lần gửi tối đa ${SO_BAI_TOI_DA} bài, nên chỉ chọn các bài đầu tiên cho đủ ${SO_BAI_TOI_DA}.`);
    setChon((c) => {
      if (hetHien) { const m = new Map(c); ds.forEach((b) => m.delete(b.id)); return m; }
      const m = new Map(c);
      for (const b of ds) { if (m.size >= SO_BAI_TOI_DA) break; m.set(b.id, b); }
      return m;
    });
  };
  const thoatNhieu = () => { setNhieu(false); setChon(new Map()); };
  const xacNhanXoa = async () => {
    if (!xoa) return;
    setDangXoa(true);
    setLoiXoa('');
    try {
      await del(`/broadcasts/articles/${encodeURIComponent(xoa.id)}`);
      setXoa(null);
      await mutate();
    } catch (e) {
      setLoiXoa(loiCua(e));
    } finally {
      setDangXoa(false);
    }
  };

  return (
    <section aria-label={tamThoi ? 'Bài tạm thời' : 'Bài viết Zalo'} className="flex flex-col gap-4 px-6 py-5 max-sm:px-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-field bg-surface px-3 sm:w-80">
          <IconTim />
          <input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm theo tiêu đề bài viết" aria-label="Tìm bài viết" className="min-w-0 flex-1 bg-transparent text-sm" />
        </label>
        <div role="group" aria-label="Loại bài viết" className="seg">
          {([['normal', 'Bài viết'], ['video', 'Video']] as const).map(([k, ten]) => (
            <button key={k} type="button" aria-pressed={loai === k} onClick={() => { setLoai(k); setTim(''); setChon(new Map()); }}>{ten}</button>
          ))}
        </div>
        {!nhieu && (
          <div role="group" aria-label="Kiểu hiển thị" className="seg">
            {([['the', 'Thẻ'], ['bang', 'Bảng số liệu']] as const).map(([k, ten]) => (
              <button key={k} type="button" aria-pressed={kieuHien === k} onClick={() => setKieuHien(k)}>{ten}</button>
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => void mutate()} disabled={isValidating} className="btn btn-ghost btn-sm">
            {isValidating && !dangTaiThem ? 'Đang tải...' : 'Làm mới'}
          </button>
          {!tamThoi && <button type="button" onClick={() => setSoan(true)} className="btn btn-ghost">Soạn bài viết</button>}
          {!tamThoi && (
            <button type="button" aria-pressed={nhieu} onClick={() => (nhieu ? thoatNhieu() : setNhieu(true))} className={`btn ${nhieu ? 'btn-secondary' : 'btn-primary'}`}>
              {nhieu ? 'Thoát gửi đồng loạt' : 'Gửi đồng loạt'}
            </button>
          )}
        </div>
      </div>
      {tamThoi && <p className="text-sm text-muted">Bài soạn dở hoặc đang chờ Zalo duyệt: chưa có link nên chỉ xem được, chưa gửi cho khách. Duyệt xong bài tự sang tab Bài viết Zalo.</p>}
      {nhieu && <p className="text-sm text-muted">Tick các bài muốn gửi (tối đa {SO_BAI_TOI_DA} bài), rồi bấm "Gửi cho khách" ở thanh dưới.</p>}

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
          {tamThoi ? `Chưa có ${kieuBai} nào đang chờ duyệt${conNua ? ' trong các bài đã tải' : ''}.` : `Chưa có ${kieuBai} nào trên Zalo OA.`}
          <span className="mt-1 block text-xs">{tamThoi ? 'Bài chưa có link sẽ hiện ở đây.' : 'Bài đăng trên Zalo OA sẽ hiện ở đây.'}</span>
        </p>
      )}
      {data && tatCa.length > 0 && ds.length === 0 && <p className="py-8 text-center text-sm text-muted">Không có bài nào khớp trong các bài đã tải. Bấm "Tải thêm" để tìm tiếp.</p>}

      {ds.length > 0 && !nhieu && kieuHien === 'bang' && (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="px-4 py-2.5 font-medium">Ngày đăng</th>
                <th className="w-[38%] px-2 py-2.5 font-medium">Bài viết</th>
                <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Lượt xem</th>
                <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Lượt thích</th>
                <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Bình luận</th>
                <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Chia sẻ</th>
                <th className="whitespace-nowrap px-3 py-2.5 font-medium">Trạng thái</th>
                <th className="px-4 py-2.5"><span className="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {ds.map((b) => (
                <tr key={b.id} className="hover:bg-fill">
                  <td className="whitespace-nowrap px-4 py-2 text-muted">{ngay(b.createdAt)}</td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-3">
                      <span className="h-12 w-20 shrink-0 overflow-hidden rounded-md border border-line bg-fill">{b.thumb && <img src={b.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}</span>
                      <span className="line-clamp-2 min-w-0 font-medium">{b.title || '(Không có tiêu đề)'}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{so(b.views)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{soHoacGach(b.likes)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{soHoacGach(b.comments)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{so(b.shares)}</td>
                  <td className="px-3 py-2">
                    <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${tamThoi || b.hidden ? 'bg-neutral-soft text-neutral-ink' : 'bg-green-soft text-green-ink'}`}>{tamThoi ? 'Chờ duyệt' : b.hidden ? 'Đã ẩn' : 'Đã xuất bản'}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <NutThaoTac
                      ten={b.title}
                      onXem={() => setDangXem(b)}
                      onSua={duocXoa && loai === 'normal' ? () => setSua(b) : undefined}
                      onXoa={duocXoa ? () => { setLoiXoa(''); setXoa(b); } : undefined}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {ds.length > 0 && !nhieu && kieuHien === 'the' && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {ds.map((b) => (
            <li key={b.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
              <div className="relative aspect-[16/9] w-full border-b border-line bg-fill">
                {b.thumb && <img src={b.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}
                <span className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-xs font-semibold ${tamThoi ? 'bg-neutral-soft text-neutral-ink' : b.hidden ? 'bg-neutral-soft text-neutral-ink' : 'bg-green-soft text-green-ink'}`}>{tamThoi ? 'Chờ duyệt' : b.hidden ? 'Đã ẩn' : 'Đang hiển thị'}</span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <p className="line-clamp-2 break-words font-semibold leading-snug">{b.title || '(Không có tiêu đề)'}</p>
                <p className="mt-auto pt-1 text-xs text-muted">
                  {[b.createdAt ? `${tamThoi ? 'Tạo' : 'Đăng'} ${ngay(b.createdAt)}` : '', tamThoi ? '' : `${so(b.views)} lượt xem`, tamThoi ? '' : `${so(b.shares)} lượt chia sẻ`].filter(Boolean).join(' · ')}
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

      {ds.length > 0 && nhieu && (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="w-12 px-4 py-2.5">
                  <input type="checkbox" checked={hetHien} onChange={doiHet} aria-label={hetHien ? 'Bỏ chọn các bài đang hiện' : `Chọn ${Math.min(ds.length, SO_BAI_TOI_DA)} bài đầu`} className="size-[18px] accent-[var(--color-brand-button)]" />
                </th>
                <th className="px-2 py-2.5 font-medium">Bài viết</th>
                <th className="px-4 py-2.5 font-medium">Ngày đăng</th>
                <th className="px-4 py-2.5 text-right font-medium">Lượt xem</th>
                <th className="px-4 py-2.5"><span className="sr-only">Xem</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {ds.map((b) => {
                const da = chon.has(b.id);
                const day = !da && chon.size >= SO_BAI_TOI_DA;
                return (
                  <tr key={b.id} className={da ? 'bg-brand-faint' : 'hover:bg-fill'}>
                    <td className="px-4 py-2">
                      <input type="checkbox" checked={da} aria-disabled={day} onChange={() => doiMot(b)} aria-label={`Chọn bài ${b.title}`} title={day ? `Tối đa ${SO_BAI_TOI_DA} bài mỗi lần` : undefined} className="size-[18px] accent-[var(--color-brand-button)]" />
                    </td>
                    <td className="px-2 py-2">
                      <label className="flex cursor-pointer items-center gap-3" onClick={(e) => { e.preventDefault(); if (!day) doiMot(b); }}>
                        <span className="h-12 w-20 shrink-0 overflow-hidden rounded-md border border-line bg-fill">{b.thumb && <img src={b.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}</span>
                        <span className="line-clamp-2 min-w-0 font-medium">{b.title || '(Không có tiêu đề)'}{b.hidden && <span className="ml-2 text-xs font-normal text-muted">(Đã ẩn)</span>}</span>
                      </label>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-muted">{ngay(b.createdAt)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{so(b.views)}</td>
                    <td className="px-4 py-2 text-right"><button type="button" onClick={() => setDangXem(b)} className="btn btn-ghost btn-sm">Xem</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && tatCa.length > 0 && (
        <div className="flex flex-col items-center gap-2 pt-1">
          {conNua && <span ref={ganCuoi} aria-hidden="true" />}
          {conNua && <button type="button" disabled={dangTaiThem} onClick={() => void setSize(size + 1)} className="btn btn-ghost">{dangTaiThem ? 'Đang tải thêm...' : 'Tải thêm bài viết'}</button>}
          <p className="text-xs text-muted">Đang hiện {so(tatCa.length)} {kieuBai} (đã tải {so(daTai.length)} / {so(tong)})</p>
        </div>
      )}

      {nhieu && (
        <div className="sticky bottom-0 z-10 -mx-6 flex flex-wrap items-center gap-3 border-t border-line bg-surface px-6 py-3 max-sm:-mx-4 max-sm:px-4">
          <p className="min-w-0 flex-1 text-sm">{chon.size ? <>Đã chọn <strong>{chon.size} bài</strong> (tối đa {SO_BAI_TOI_DA})</> : <span className="text-muted">Chưa chọn bài nào.</span>}</p>
          {chon.size > 0 && <button type="button" onClick={() => setChon(new Map())} className="btn btn-ghost">Bỏ chọn</button>}
          <button type="button" onClick={() => (chon.size ? setGuiNhieu(true) : thongBao('Chưa chọn bài viết', 'Bạn tick ít nhất một bài rồi bấm lại nhé.'))} className="btn btn-primary">Gửi cho khách</button>
        </div>
      )}

      {dangXem && <XemBaiViet bai={dangXem} onClose={() => setDangXem(null)} />}
      {soan && <SoanBaiViet onClose={() => setSoan(false)} onDaTao={() => void mutate()} />}
      {sua && <SoanBaiViet suaId={sua.id} onClose={() => setSua(null)} onDaTao={() => { void mutate(); thongBao('Đã lưu bài viết', 'Zalo có thể mất ít phút để cập nhật nội dung mới. Bấm "Làm mới" nếu chưa thấy thay đổi.'); }} />}
      {xoa && (
        <Modal
          title="Xoá bài viết trên Zalo?"
          onClose={() => { if (!dangXoa) setXoa(null); }}
          width={480}
          footer={
            <div className="flex w-full justify-end gap-2">
              <button type="button" disabled={dangXoa} onClick={() => setXoa(null)} className="btn btn-ghost">Giữ lại</button>
              <button type="button" disabled={dangXoa} onClick={() => void xacNhanXoa()} className="btn btn-danger">{dangXoa ? 'Đang xoá...' : 'Xoá bài'}</button>
            </div>
          }
        >
          <p className="break-words text-sm font-semibold">{xoa.title || '(Không có tiêu đề)'}</p>
          <p className="mt-2 text-sm text-muted">Bài bị xoá khỏi Zalo OA, không khôi phục được. Khách đã nhận link bài này sẽ không mở được nữa.</p>
          {loiXoa && <p role="alert" className="mt-3 rounded-lg border border-alert-line bg-brand-faint px-3 py-2 text-sm text-brand-text">Không xoá được: {loiXoa}</p>}
        </Modal>
      )}
      {hopTB}
      {guiNhieu && <GuiBaiModal bai={[...chon.values()].map(baiChon)} onClose={() => setGuiNhieu(false)} onDaHen={() => { setGuiNhieu(false); thoatNhieu(); }} />}
    </section>
  );
}

/**
 * Hộp "Tìm bài viết Zalo" trong hội thoại (menu ⋯, làm lại 2026-12-08): tick nhiều bài rồi "Gửi cho khách này"
 * (gửi kiểu thẻ hoặc link, có 10 giây thu hồi), hoặc "Chèn link vào ô soạn" để sale tự sửa rồi gửi.
 */
export function TimBaiVietDialog({ khach, onClose, onChen }: { khach: KhachMot; onClose: () => void; onChen: (chu: string) => void }) {
  const [tim, setTim] = useState('');
  const [chon, setChon] = useState<Map<string, BaiViet>>(new Map());
  const [gui, setGui] = useState(false);
  const { data, error, isLoading, isValidating, size, setSize, mutate } = useSWRInfinite<Trang>(
    (i, truoc: Trang | null) => (truoc && truoc.items.length < MOI_LAN ? null : `/broadcasts/articles?type=normal&skip=${i * MOI_LAN}&take=${MOI_LAN}`),
    fetcher,
    { revalidateFirstPage: false, revalidateOnFocus: false },
  );
  const tong = data?.[0]?.total ?? 0;
  const tatCa = (data?.flatMap((t) => t.items) ?? []).filter((b) => !b.hidden && !!b.link);
  const t = tim.trim().toLowerCase();
  const ds = t ? tatCa.filter((b) => b.title.toLowerCase().includes(t)) : tatCa;
  const conNua = !!data && (data.flatMap((x) => x.items).length < tong) && (data[data.length - 1]?.items.length ?? 0) >= MOI_LAN;
  const dangTaiThem = isValidating && !!data && size > data.length;
  const ganCuoi = useTuTaiThem(conNua && !dangTaiThem && !error, () => void setSize(size + 1));
  const [hopTB, thongBao] = useThongBao();
  const doiMot = (b: BaiViet) => {
    if (!chon.has(b.id) && chon.size >= SO_BAI_TOI_DA) { thongBao(`Đã đủ ${SO_BAI_TOI_DA} bài`, `Mỗi lần gửi tối đa ${SO_BAI_TOI_DA} bài. Bỏ tick một bài khác nếu muốn chọn bài này.`); return; }
    setChon((c) => {
      const m = new Map(c);
      if (m.has(b.id)) m.delete(b.id);
      else m.set(b.id, b);
      return m;
    });
  };
  const daChon = [...chon.values()];

  if (gui) return <GuiBaiModal bai={daChon.map(baiChon)} motKhach={khach} onClose={() => setGui(false)} onDaHen={onClose} />;

  return (
    <Modal
      title="Tìm bài viết Zalo"
      subtitle={<>Tick một hoặc nhiều bài để gửi cho <strong className="text-ink">{khach.ten}</strong>.</>}
      onClose={onClose}
      width={640}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 text-sm text-muted">{chon.size ? `Đã chọn ${chon.size} bài` : 'Chưa chọn bài nào'}</span>
          <button type="button" onClick={() => !chon.size ? thongBao('Chưa chọn bài viết', 'Bạn tick ít nhất một bài rồi bấm lại nhé.') : onChen(daChon.map((b) => `${b.title}\n${b.link}`).join('\n\n'))} className="btn btn-ghost">Chèn link vào ô soạn</button>
          <button type="button" onClick={() => (chon.size ? setGui(true) : thongBao('Chưa chọn bài viết', 'Bạn tick ít nhất một bài rồi bấm lại nhé.'))} className="btn btn-primary">Gửi cho khách này</button>
        </div>
      }
    >
      <label className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-field bg-surface px-3">
        <IconTim />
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
          {ds.map((b) => {
            const da = chon.has(b.id);
            const day = !da && chon.size >= SO_BAI_TOI_DA;
            return (
              <li key={b.id}>
                <label className={`flex items-center gap-3 rounded-lg border p-2.5 ${da ? 'border-brand-button bg-brand-faint' : 'border-line bg-surface hover:bg-fill'} ${day ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                  <input type="checkbox" checked={da} aria-disabled={day} onChange={() => doiMot(b)} className="size-[18px] shrink-0 accent-[var(--color-brand-button)]" />
                  <span className="size-14 shrink-0 overflow-hidden rounded-md border border-line bg-fill">
                    {b.thumb && <img src={b.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 break-words text-sm font-semibold leading-snug">{b.title || '(Không có tiêu đề)'}</span>
                    <span className="mt-0.5 block text-xs text-muted">{[b.createdAt ? `Đăng ${ngay(b.createdAt)}` : '', `${so(b.views)} lượt xem`].filter(Boolean).join(' · ')}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {conNua && <div className="flex justify-center pt-3"><span ref={ganCuoi} aria-hidden="true" /><button type="button" disabled={dangTaiThem} onClick={() => void setSize(size + 1)} className="btn btn-ghost">{dangTaiThem ? 'Đang tải thêm...' : 'Tải thêm bài viết'}</button></div>}
      {hopTB}
    </Modal>
  );
}

/**
 * Nút "Thao tác" ở bảng số liệu bài viết (2026-12-09): Xem, Sửa, Xoá (Sửa và Xoá chỉ admin toàn quyền, admin phòng).
 * Bảng nằm trong khung cuộn ngang nên menu dùng vị trí cố định theo nút, đóng khi cuộn, đổi cỡ, bấm ra ngoài hoặc Esc.
 */
function NutThaoTac({ ten, onXem, onSua, onXoa }: { ten: string; onXem: () => void; onSua?: () => void; onXoa?: () => void }) {
  const [viTri, setViTri] = useState<{ top: number; right: number } | null>(null);
  const nut = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!viTri) return;
    const dong = () => setViTri(null);
    const bam = (e: MouseEvent | TouchEvent) => {
      const n = e.target as Node;
      if (!menu.current?.contains(n) && !nut.current?.contains(n)) dong();
    };
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') { dong(); nut.current?.focus(); } };
    document.addEventListener('mousedown', bam);
    document.addEventListener('touchstart', bam);
    document.addEventListener('keydown', phim);
    window.addEventListener('scroll', dong, true);
    window.addEventListener('resize', dong);
    menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('mousedown', bam);
      document.removeEventListener('touchstart', bam);
      document.removeEventListener('keydown', phim);
      window.removeEventListener('scroll', dong, true);
      window.removeEventListener('resize', dong);
    };
  }, [viTri]);
  const bat = () => {
    if (viTri) return setViTri(null);
    const r = nut.current?.getBoundingClientRect();
    if (!r) return;
    // Gần đáy màn hình thì mở lên trên để không bị che.
    const cao = 44 * (1 + (onSua ? 1 : 0) + (onXoa ? 1 : 0)) + 8;
    setViTri({ top: window.innerHeight - r.bottom < cao + 8 ? r.top - cao - 4 : r.bottom + 4, right: window.innerWidth - r.right });
  };
  const chon = (f: () => void) => () => { setViTri(null); f(); };
  const muc = 'flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-fill';
  return (
    <>
      <button ref={nut} type="button" onClick={bat} aria-haspopup="menu" aria-expanded={!!viTri} aria-label={`Thao tác với bài ${ten}`} className="btn btn-ghost btn-sm gap-1.5">
        Thao tác
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {viTri && (
        <div ref={menu} role="menu" aria-label={`Thao tác với bài ${ten}`} style={{ top: viTri.top, right: viTri.right }} className="fixed z-40 w-40 rounded-xl border border-line bg-surface p-1 text-left shadow-lg">
          <button type="button" role="menuitem" onClick={chon(onXem)} className={muc}>
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
            Xem
          </button>
          {onSua && (
            <button type="button" role="menuitem" onClick={chon(onSua)} className={muc}>
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
              Sửa
            </button>
          )}
          {onXoa && (
            <button type="button" role="menuitem" onClick={chon(onXoa)} className={`${muc} text-brand-text hover:bg-brand-faint`}>
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></svg>
              Xoá
            </button>
          )}
        </div>
      )}
    </>
  );
}
