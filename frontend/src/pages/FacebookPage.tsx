import { useState } from 'react';
import useSWR from 'swr';
import { DeleteButton, ErrorText, inputClass, primaryClass, secondaryClass } from '@/components/ui';
import { api, del, fetcher, loiCua, patch, post } from '@/lib/api';
import type { Me } from '@/lib/types';

type Bai = { id: string; noiDung: string; thoiGian: string | null; link: string | null; anh: string | null; soBinhLuan: number };
type BinhLuan = {
  id: string; nguoi: string; cuaTrang: boolean; noiDung: string; thoiGian: string | null; anh: string | null;
  daAn: boolean; anDuoc: boolean; xoaDuoc: boolean; nhanRiengDuoc: boolean; traLoi: BinhLuan[];
};

/** Không tự tải lại khi quay lại cửa sổ: mỗi lần đọc đều tính vào hạn mức gọi API của Meta. */
const TUY_CHON = { revalidateOnFocus: false, shouldRetryOnError: false };

const gioVN = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export default function FacebookPage() {
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  const quanLy = me?.role === 'ADMIN' || me?.role === 'DEPT_ADMIN';
  const [trang, setTrang] = useState<string[]>([]);
  const after = trang.at(-1);
  const bai = useSWR<{ items: Bai[]; tiep: string | null }>(`/facebook-page/posts${after ? `?after=${encodeURIComponent(after)}` : ''}`, fetcher, TUY_CHON);
  const lamMoi = () => void bai.mutate();

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Trang Facebook</h1>
            <p className="text-sm text-muted">Bài viết và bình luận trên Trang của công ty.</p>
          </div>
          <button type="button" className={secondaryClass} onClick={lamMoi} disabled={bai.isValidating}>{bai.isValidating ? 'Đang tải...' : 'Làm mới'}</button>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Bài đã đăng</h2>
          {bai.isLoading && <p className="text-sm text-muted">Đang tải...</p>}
          <ErrorText>{bai.error ? loiCua(bai.error) : ''}</ErrorText>
          {bai.data && !bai.data.items.length && <p className="text-sm text-muted">Trang chưa có bài nào.</p>}
          {bai.data?.items.map((b) => <TheBai key={b.id} bai={b} quanLy={quanLy} />)}
          {(trang.length > 0 || bai.data?.tiep) && (
            <nav aria-label="Chuyển trang" className="flex justify-between gap-2">
              <button type="button" className={secondaryClass} disabled={!trang.length} onClick={() => setTrang(trang.slice(0, -1))}>Bài mới hơn</button>
              <button type="button" className={secondaryClass} disabled={!bai.data?.tiep} onClick={() => bai.data?.tiep && setTrang([...trang, bai.data.tiep])}>Bài cũ hơn</button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}

function TheBai({ bai, quanLy }: { bai: Bai; quanLy: boolean }) {
  const [mo, setMo] = useState(false);
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex gap-3">
        {bai.anh && <img src={bai.anh} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-20 shrink-0 rounded-lg object-cover" />}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">{gioVN(bai.thoiGian)}</p>
          <p className="line-clamp-4 whitespace-pre-line break-words text-sm">{bai.noiDung || 'Bài không có chữ'}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={secondaryClass} aria-expanded={mo} onClick={() => setMo(!mo)}>{mo ? 'Đóng bình luận' : `Bình luận (${bai.soBinhLuan})`}</button>
        {bai.link && <a href={bai.link} target="_blank" rel="noreferrer" className={secondaryClass}>Xem trên Facebook</a>}
      </div>
      {mo && <DanhSachBinhLuan baiId={bai.id} quanLy={quanLy} />}
    </article>
  );
}

function DanhSachBinhLuan({ baiId, quanLy }: { baiId: string; quanLy: boolean }) {
  const [them, setThem] = useState<BinhLuan[]>([]);
  const [tiepThem, setTiepThem] = useState<string | null | undefined>(undefined);
  const [loi, setLoi] = useState('');
  const ds = useSWR<{ items: BinhLuan[]; tiep: string | null }>(`/facebook-page/posts/${baiId}/comments`, fetcher, TUY_CHON);
  const tiep = tiepThem === undefined ? ds.data?.tiep : tiepThem;
  // Sau khi trả lời/ẩn/xoá thì tải lại từ đầu, bỏ các trang đã tải thêm để không hiện dữ liệu cũ.
  const taiLai = () => {
    setThem([]);
    setTiepThem(undefined);
    void ds.mutate();
  };
  const taiThem = async () => {
    setLoi('');
    try {
      const j = await api<{ items: BinhLuan[]; tiep: string | null }>(`/facebook-page/posts/${baiId}/comments?after=${encodeURIComponent(tiep!)}`);
      setThem([...them, ...j.items]);
      setTiepThem(j.tiep);
    } catch (e) {
      setLoi(loiCua(e));
    }
  };
  const tat = [...(ds.data?.items ?? []), ...them];
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {ds.isLoading && <p className="text-sm text-muted">Đang tải bình luận...</p>}
      <ErrorText>{ds.error ? loiCua(ds.error) : loi}</ErrorText>
      {ds.data && !tat.length && <p className="text-sm text-muted">Chưa có bình luận.</p>}
      {tat.map((c) => (
        <div key={c.id} className="flex flex-col gap-2">
          <MotBinhLuan bl={c} quanLy={quanLy} goc onDoi={taiLai} />
          {c.traLoi.map((t) => <div key={t.id} className="ml-6"><MotBinhLuan bl={t} quanLy={quanLy} onDoi={taiLai} /></div>)}
        </div>
      ))}
      {tiep && <button type="button" className={`${secondaryClass} self-center`} onClick={() => void taiThem()}>Xem thêm bình luận</button>}
    </div>
  );
}

function MotBinhLuan({ bl, quanLy, goc = false, onDoi }: { bl: BinhLuan; quanLy: boolean; goc?: boolean; onDoi: () => void }) {
  const [kieu, setKieu] = useState<'' | 'reply' | 'private-reply'>('');
  const [chu, setChu] = useState('');
  const [ban, setBan] = useState(false);
  const [loi, setLoi] = useState('');
  const [daNhan, setDaNhan] = useState(false);
  const chay = async (viec: () => Promise<unknown>, sau: () => void = onDoi) => {
    setLoi('');
    setBan(true);
    try {
      await viec();
      setKieu('');
      setChu('');
      sau();
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setBan(false);
    }
  };
  const nut = 'btn btn-secondary btn-sm min-h-11';
  return (
    <div className="flex flex-col gap-2">
      <div className={`rounded-lg px-3 py-2 ${bl.cuaTrang ? 'bg-blue-soft/40' : 'bg-page'}`}>
        <p className="text-xs text-muted"><strong className="text-ink">{bl.nguoi}</strong> · {gioVN(bl.thoiGian)}{bl.daAn && ' · Đang ẩn'}</p>
        <p className="whitespace-pre-line break-words text-sm">{bl.noiDung}</p>
        {bl.anh && <img src={bl.anh} alt="Ảnh trong bình luận" loading="lazy" referrerPolicy="no-referrer" className="mt-1 max-h-40 rounded-lg" />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {goc && <button type="button" className={nut} onClick={() => setKieu(kieu === 'reply' ? '' : 'reply')}>Trả lời</button>}
        {!bl.cuaTrang && bl.nhanRiengDuoc && !daNhan && <button type="button" className={nut} onClick={() => setKieu(kieu === 'private-reply' ? '' : 'private-reply')}>Nhắn riêng</button>}
        {daNhan && <span role="status" className="text-xs text-muted">Đã nhắn riêng. Khách trả lời thì hội thoại hiện ở trang Hội thoại.</span>}
        {!bl.cuaTrang && bl.anDuoc && <button type="button" className={nut} disabled={ban} onClick={() => void chay(() => patch(`/facebook-page/comments/${bl.id}`, { hidden: !bl.daAn }))}>{bl.daAn ? 'Hiện lại' : 'Ẩn'}</button>}
        {quanLy && bl.xoaDuoc && <DeleteButton label="Xoá bình luận" onConfirm={() => void chay(() => del(`/facebook-page/comments/${bl.id}`))} />}
      </div>
      {kieu && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <textarea aria-label={kieu === 'reply' ? 'Câu trả lời công khai' : 'Tin nhắn riêng'} placeholder={kieu === 'reply' ? 'Trả lời công khai dưới bình luận' : 'Tin gửi riêng vào Messenger (mỗi bình luận một lần, trong 7 ngày)'} value={chu} onChange={(e) => setChu(e.target.value)} maxLength={2000} rows={2} autoFocus className={`${inputClass} py-2.5`} />
          <button type="button" className={primaryClass} disabled={ban || !chu.trim()} onClick={() => void chay(() => post(`/facebook-page/comments/${bl.id}/${kieu}`, { message: chu.trim() }), kieu === 'reply' ? onDoi : () => setDaNhan(true))}>{ban ? 'Đang gửi...' : 'Gửi'}</button>
        </div>
      )}
      <ErrorText>{loi}</ErrorText>
    </div>
  );
}
