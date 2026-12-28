import { useState } from 'react';
import useSWR from 'swr';
import { DatePicker } from '@/components/DatePicker';
import { DeleteButton, ErrorText, Field, IconPlus, Segmented, inputClass, primaryClass, secondaryClass } from '@/components/ui';
import { api, del, fetcher, loiCua, patch, post, postForm } from '@/lib/api';
import type { Me } from '@/lib/types';

type Bai = { id: string; noiDung: string; thoiGian: string | null; link: string | null; anh: string | null; soBinhLuan: number };
type BinhLuan = {
  id: string; nguoi: string; cuaTrang: boolean; noiDung: string; thoiGian: string | null; anh: string | null;
  daAn: boolean; anDuoc: boolean; xoaDuoc: boolean; nhanRiengDuoc: boolean; traLoi: BinhLuan[];
};

type SoLieuTrang = Record<'theoDoi' | 'luotXem' | 'nguoiXem' | 'tuongTac' | 'ghePage' | 'theoDoiMoi' | 'boTheoDoi', number | null>;
type SoLieuBai = Record<'luotXem' | 'nguoiXem' | 'luotBam' | 'camXuc', number | null>;

/** Đăng, sửa, xoá bài viết: đang hoãn (2026-12-28). Backend chặn bằng cờ cùng tên ở common/facebook.ts, mở lại thì đổi cả hai. */
const DANG_BAI_BAT: boolean = false;

/** Không tự tải lại khi quay lại cửa sổ: mỗi lần đọc đều tính vào hạn mức gọi API của Meta. */
const TUY_CHON = { revalidateOnFocus: false, shouldRetryOnError: false };

const gioVN = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export default function FacebookPage() {
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  const quanLy = me?.role === 'ADMIN' || me?.role === 'DEPT_ADMIN';
  const dangBai = DANG_BAI_BAT && quanLy;
  const [trang, setTrang] = useState<string[]>([]);
  const after = trang.at(-1);
  const bai = useSWR<{ items: Bai[]; tiep: string | null }>(`/facebook-page/posts${after ? `?after=${encodeURIComponent(after)}` : ''}`, fetcher, TUY_CHON);
  const hen = useSWR<{ items: Bai[] }>(dangBai ? '/facebook-page/scheduled' : null, fetcher, TUY_CHON);
  const lamMoi = () => {
    void bai.mutate();
    if (dangBai) void hen.mutate();
  };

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

        {dangBai && <SoanBai onXong={lamMoi} />}
        {quanLy && <SoLieuCaTrang />}

        {dangBai && (!!hen.error || !!hen.data?.items.length) && (
          <section className="flex flex-col gap-2">
            <h2 className="text-base font-semibold">Đang hẹn đăng</h2>
            <ErrorText>{hen.error ? loiCua(hen.error) : ''}</ErrorText>
            {hen.data?.items.map((b) => <BaiHen key={b.id} bai={b} onDoi={lamMoi} />)}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Bài đã đăng</h2>
          {bai.isLoading && <p className="text-sm text-muted">Đang tải...</p>}
          <ErrorText>{bai.error ? loiCua(bai.error) : ''}</ErrorText>
          {bai.data && !bai.data.items.length && <p className="text-sm text-muted">Trang chưa có bài nào.</p>}
          {bai.data?.items.map((b) => <TheBai key={b.id} bai={b} quanLy={quanLy} onDoi={lamMoi} />)}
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

function LuoiSo({ o }: { o: [string, number | null][] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {o.map(([ten, so]) => (
        <div key={ten} className="flex min-w-0 flex-col rounded-lg bg-page px-3 py-2">
          <dt className="text-xs text-muted">{ten}</dt>
          <dd className={so === null ? 'text-sm text-muted' : 'text-lg font-semibold tabular-nums'}>{so === null ? 'Chưa có' : so.toLocaleString('vi-VN')}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Số liệu cả Trang, chỉ admin và admin phòng (backend cũng chặn). */
function SoLieuCaTrang() {
  const [ky, setKy] = useState<'week' | 'days_28'>('days_28');
  const { data: s, error, isLoading } = useSWR<SoLieuTrang>(`/facebook-page/insights?period=${ky}`, fetcher, TUY_CHON);
  const trong = !!s && Object.values(s).every((v) => v === null);
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Số liệu Trang</h2>
        <Segmented label="Kỳ số liệu" value={ky} onChange={setKy} items={[{ key: 'week', label: '7 ngày' }, { key: 'days_28', label: '28 ngày' }]} />
      </div>
      {isLoading && <p className="text-sm text-muted">Đang tải số liệu...</p>}
      <ErrorText>{error ? loiCua(error) : ''}</ErrorText>
      {trong && <p className="text-sm text-muted">Facebook chưa trả số liệu. Trang cần từ 100 lượt thích trở lên.</p>}
      {s && !trong && (
        <>
          <LuoiSo o={[['Người theo dõi', s.theoDoi], ['Lượt xem', s.luotXem], ['Người xem', s.nguoiXem], ['Tương tác bài viết', s.tuongTac], ['Lượt ghé Trang', s.ghePage], ['Theo dõi mới', s.theoDoiMoi], ['Bỏ theo dõi', s.boTheoDoi]]} />
          <p className="text-xs text-muted">Số do Facebook tính, phần lớn cập nhật mỗi ngày một lần.</p>
        </>
      )}
    </section>
  );
}

function SoLieuMotBai({ baiId }: { baiId: string }) {
  const { data: s, error, isLoading } = useSWR<SoLieuBai>(`/facebook-page/posts/${baiId}/insights`, fetcher, TUY_CHON);
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      {isLoading && <p className="text-sm text-muted">Đang tải số liệu...</p>}
      <ErrorText>{error ? loiCua(error) : ''}</ErrorText>
      {s && <LuoiSo o={[['Lượt xem', s.luotXem], ['Người xem', s.nguoiXem], ['Lượt bấm', s.luotBam], ['Cảm xúc', s.camXuc]]} />}
      {s && <p className="text-xs text-muted">Tính từ lúc đăng bài.</p>}
    </div>
  );
}

function SoanBai({ onXong }: { onXong: () => void }) {
  const [mo, setMo] = useState(false);
  const [chu, setChu] = useState('');
  const [link, setLink] = useState('');
  const [anh, setAnh] = useState<File | null>(null);
  const [ngay, setNgay] = useState('');
  const [gio, setGio] = useState('09:00');
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [xong, setXong] = useState('');

  const gui = async () => {
    setLoi('');
    setDang(true);
    try {
      const form = new FormData();
      if (chu.trim()) form.append('message', chu.trim());
      if (link.trim()) form.append('link', link.trim());
      if (ngay) form.append('scheduledAt', new Date(`${ngay}T${gio || '09:00'}:00+07:00`).toISOString());
      if (anh) form.append('image', anh);
      await postForm('/facebook-page/posts', form);
      setXong(ngay ? 'Đã hẹn đăng bài.' : 'Đã đăng bài lên Trang.');
      setChu('');
      setLink('');
      setAnh(null);
      setNgay('');
      setMo(false);
      onXong();
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setDang(false);
    }
  };

  if (!mo) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={primaryClass} onClick={() => { setMo(true); setXong(''); }}><IconPlus />Soạn bài viết</button>
        {xong && <p role="status" className="text-sm text-muted">{xong}</p>}
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <Field label="Nội dung">
        <textarea value={chu} onChange={(e) => setChu(e.target.value)} rows={5} maxLength={10_000} className={`${inputClass} min-h-32 resize-y py-2.5`} />
      </Field>
      <Field label="Link đính kèm (không bắt buộc)">
        <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" className={inputClass} disabled={!!anh} />
      </Field>
      <Field label="Ảnh (không bắt buộc, không dùng cùng link)">
        <input key={anh ? 'co' : 'trong'} type="file" accept="image/jpeg,image/png,image/webp" disabled={!!link.trim()} onChange={(e) => setAnh(e.target.files?.[0] ?? null)} className="text-sm" />
      </Field>
      {anh && <button type="button" className="btn btn-secondary btn-sm self-start" onClick={() => setAnh(null)}>Bỏ ảnh {anh.name}</button>}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5 text-sm font-medium">
          Hẹn ngày đăng (bỏ trống là đăng ngay)
          <DatePicker label="Ngày hẹn đăng" value={ngay} onChange={setNgay} clearable placeholder="Đăng ngay" />
        </div>
        {ngay && (
          <Field label="Giờ đăng (giờ Việt Nam)">
            <input type="time" value={gio} onChange={(e) => setGio(e.target.value)} className={inputClass} />
          </Field>
        )}
      </div>
      <ErrorText>{loi}</ErrorText>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={secondaryClass} onClick={() => setMo(false)} disabled={dang}>Đóng</button>
        <button type="button" className={primaryClass} onClick={() => void gui()} disabled={dang || (!chu.trim() && !link.trim() && !anh)}>
          {dang ? 'Đang gửi...' : ngay ? 'Hẹn đăng' : 'Đăng ngay'}
        </button>
      </div>
    </section>
  );
}

/** Bài hẹn giờ chưa lên Trang, huỷ được. */
function BaiHen({ bai, onDoi }: { bai: Bai; onDoi: () => void }) {
  const [loi, setLoi] = useState('');
  const huy = async () => {
    setLoi('');
    try {
      await del(`/facebook-page/posts/${bai.id}`);
      onDoi();
    } catch (e) {
      setLoi(loiCua(e));
    }
  };
  return (
    <article className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted">Đăng lúc {gioVN(bai.thoiGian)}</p>
        <p className="line-clamp-2 break-words text-sm">{bai.noiDung || 'Bài không có chữ'}</p>
        <ErrorText>{loi}</ErrorText>
      </div>
      <DeleteButton label="Huỷ bài hẹn đăng" onConfirm={() => void huy()} />
    </article>
  );
}

function TheBai({ bai, quanLy, onDoi }: { bai: Bai; quanLy: boolean; onDoi: () => void }) {
  const [mo, setMo] = useState(false);
  const [moSo, setMoSo] = useState(false);
  const [sua, setSua] = useState<string | null>(null);
  const [ban, setBan] = useState(false);
  const [loi, setLoi] = useState('');
  const chay = async (viec: () => Promise<unknown>) => {
    setLoi('');
    setBan(true);
    try {
      await viec();
      setSua(null);
      onDoi();
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setBan(false);
    }
  };
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex gap-3">
        {bai.anh && <img src={bai.anh} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-20 shrink-0 rounded-lg object-cover" />}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">{gioVN(bai.thoiGian)}</p>
          {sua === null && <p className="line-clamp-4 whitespace-pre-line break-words text-sm">{bai.noiDung || 'Bài không có chữ'}</p>}
        </div>
      </div>
      {sua !== null && (
        <div className="flex flex-col gap-2">
          <textarea aria-label="Nội dung bài viết" value={sua} onChange={(e) => setSua(e.target.value)} rows={5} maxLength={10_000} className={`${inputClass} min-h-28 py-2.5`} />
          <p className="text-xs text-muted">Facebook chỉ cho sửa bài đăng từ trang quản trị này. Bài đăng ở nơi khác thì sửa trên Facebook.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={secondaryClass} disabled={ban} onClick={() => { setSua(null); setLoi(''); }}>Huỷ</button>
            <button type="button" className={primaryClass} disabled={ban || !sua.trim()} onClick={() => void chay(() => patch(`/facebook-page/posts/${bai.id}`, { message: sua.trim() }))}>{ban ? 'Đang lưu...' : 'Lưu'}</button>
          </div>
        </div>
      )}
      <ErrorText>{loi}</ErrorText>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={secondaryClass} aria-expanded={mo} onClick={() => setMo(!mo)}>{mo ? 'Đóng bình luận' : `Bình luận (${bai.soBinhLuan})`}</button>
        {quanLy && <button type="button" className={secondaryClass} aria-expanded={moSo} onClick={() => setMoSo(!moSo)}>{moSo ? 'Đóng số liệu' : 'Số liệu'}</button>}
        {bai.link && <a href={bai.link} target="_blank" rel="noreferrer" className={secondaryClass}>Xem trên Facebook</a>}
        {DANG_BAI_BAT && quanLy && sua === null && <button type="button" className={secondaryClass} onClick={() => setSua(bai.noiDung)}>Sửa</button>}
        {DANG_BAI_BAT && quanLy && <DeleteButton label="Xoá bài viết khỏi Trang" onConfirm={() => void chay(() => del(`/facebook-page/posts/${bai.id}`))} />}
      </div>
      {moSo && <SoLieuMotBai baiId={bai.id} />}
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
