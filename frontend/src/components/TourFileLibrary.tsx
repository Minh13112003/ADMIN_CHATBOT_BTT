import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import useSWR from 'swr';
import { ErrorText, IconPlus, inputClass, primaryClass, secondaryClass } from '@/components/ui';
import { fetcher, linkTep, loiCua, postForm } from '@/lib/api';

export type TourFile = {
  id: string;
  name: string;
  folder: string;
  type: string;
  size: number;
  createdAt: string;
};

type Loai = 'Ảnh' | 'Video' | 'PDF';

const ENDPOINT = '/tour-library';
const NHAN = '.jpg,.jpeg,.png,.webp,.pdf,.mp4';
const kind = (type: string): Loai => type.startsWith('video/') ? 'Video' : type.startsWith('image/') ? 'Ảnh' : 'PDF';
const size = (bytes: number) => bytes < 1024 * 1024
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${(bytes / (1024 * 1024)).toLocaleString('vi', { maximumFractionDigits: 1 })} MB`;
const normalized = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();
const ngay = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });

const MAU: Record<Loai, string> = {
  'Ảnh': 'bg-green-soft text-green-ink',
  Video: 'bg-blue-soft text-blue-ink',
  PDF: 'bg-brand-soft text-brand-text',
};

function IconLoai({ loai, size: s = 22 }: { loai: Loai; size?: number }) {
  const p = { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (loai === 'Ảnh') return <svg {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-9 9" /></svg>;
  if (loai === 'Video') return <svg {...p}><rect x="3" y="5" width="13" height="14" rx="2.5" /><path d="m16 10 5-3v10l-5-3z" /></svg>;
  return <svg {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>;
}

function IconThuMuc() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>;
}

export function TourFileLibrary({ onSelect }: { onSelect?: (file: TourFile) => void }) {
  const { data, error, isLoading, mutate } = useSWR<TourFile[]>(ENDPOINT, fetcher);
  const [folder, setFolder] = useState('');
  const [query, setQuery] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [notice, setNotice] = useState('');

  const all = data ?? [];
  const dem = new Map<string, number>();
  for (const f of all) dem.set(f.folder, (dem.get(f.folder) ?? 0) + 1);
  const folders = [...dem.keys()].sort((a, b) => a.localeCompare(b, 'vi'));
  const q = normalized(query);
  const files = all.filter((file) =>
    (!folder || file.folder === folder) && normalized(`${file.name} ${file.folder} ${kind(file.type)}`).includes(q));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 basis-60">
          <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input type="search" className={`${inputClass} pl-10`} aria-label="Tìm tệp trong kho"
            placeholder="Tìm theo tên tệp, loại hoặc thư mục…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        {!showUpload && (
          <button type="button" className={primaryClass} onClick={() => { setShowUpload(true); setNotice(''); }}>
            <IconPlus />Tải tệp lên
          </button>
        )}
      </div>

      {showUpload && (
        <TaiLen
          folders={folders}
          macDinh={folder}
          onClose={() => setShowUpload(false)}
          onXong={async (file) => {
            await mutate((current) => [file, ...(current ?? []).filter((item) => item.id !== file.id)], { revalidate: true, rollbackOnError: false });
            setFolder(file.folder);
            setQuery('');
            setShowUpload(false);
            setNotice(`Đã lưu "${file.name}" vào ${file.folder}`);
          }}
        />
      )}

      {notice && <p role="status" className="break-words rounded-lg bg-green-soft px-3 py-2 text-sm text-green-ink">{notice}</p>}

      {folders.length > 0 && (
        <nav aria-label="Thư mục" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <ChipThuMuc ten="Tất cả" so={all.length} chon={!folder} onClick={() => setFolder('')} />
          {folders.map((item) => (
            <ChipThuMuc key={item} ten={item} so={dem.get(item) ?? 0} chon={folder === item} onClick={() => setFolder(item)} />
          ))}
        </nav>
      )}

      {isLoading && <p role="status" className="text-sm text-muted">Đang tải kho tài liệu…</p>}
      {error && (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorText>{loiCua(error)}</ErrorText>
          <button className={secondaryClass} type="button" onClick={() => void mutate()}>Thử lại</button>
        </div>
      )}
      {data && !files.length && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-surface px-4 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-fill text-muted"><IconThuMuc /></span>
          <p className="text-sm font-medium">{all.length ? 'Không tìm thấy tệp phù hợp' : 'Kho chưa có tệp nào'}</p>
          <p className="text-sm text-muted">{all.length ? 'Thử từ khoá khác hoặc chọn thư mục "Tất cả".' : 'Bấm "Tải tệp lên" để thêm tài liệu đầu tiên.'}</p>
        </div>
      )}

      {files.length > 0 && (
        <ul className={`grid gap-3 ${onSelect ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {files.map((file) => <TheTep key={file.id} file={file} onSelect={onSelect} hienThuMuc={!folder} />)}
        </ul>
      )}
    </div>
  );
}

function ChipThuMuc({ ten, so, chon, onClick }: { ten: string; so: number; chon: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={chon} title={ten}
      className={`flex min-h-11 max-w-[16rem] shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors ${chon ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink hover:border-muted'}`}>
      <span className="truncate">{ten}</span>
      <span className={`rounded-full px-1.5 text-xs tabular-nums ${chon ? 'bg-white/25' : 'bg-fill text-muted'}`}>{so}</span>
    </button>
  );
}

function TheTep({ file, onSelect, hienThuMuc }: { file: TourFile; onSelect?: (file: TourFile) => void; hienThuMuc: boolean }) {
  const url = linkTep(`${ENDPOINT}/${file.id}/content`);
  const loai = kind(file.type);
  const [loiAnh, setLoiAnh] = useState(false);
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Xem ${file.name}`}
        className={`grid h-32 place-items-center overflow-hidden ${loai === 'Ảnh' && !loiAnh ? 'bg-fill' : MAU[loai]}`}>
        {loai === 'Ảnh' && !loiAnh
          ? <img src={url} alt="" loading="lazy" onError={() => setLoiAnh(true)} className="size-full object-cover" />
          : <span className="flex flex-col items-center gap-1"><IconLoai loai={loai} size={36} /><span className="text-xs font-semibold">{loai}</span></span>}
      </a>
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
        <strong className="line-clamp-2 break-words text-sm" title={file.name}>{file.name}</strong>
        {hienThuMuc && (
          <span className="flex min-w-0 items-center gap-1 text-xs text-muted" title={file.folder}>
            <IconThuMuc /><span className="truncate">{file.folder}</span>
          </span>
        )}
        <span className="text-xs text-muted">{loai} · {size(file.size)} · {ngay(file.createdAt)}</span>
      </div>
      <div className="flex gap-2 border-t border-line p-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className={`${secondaryClass} flex-1`}>Xem</a>
        {onSelect
          ? <button type="button" className={`${primaryClass} flex-1`} onClick={() => onSelect(file)}>Chọn</button>
          : <a href={`${url}?download=1`} className={`${secondaryClass} flex-1`}>Tải xuống</a>}
      </div>
    </li>
  );
}

function TaiLen({ folders, macDinh, onClose, onXong }: {
  folders: string[]; macDinh: string; onClose: () => void; onXong: (file: TourFile) => Promise<void>;
}) {
  const [thuMuc, setThuMuc] = useState(macDinh);
  const [tep, setTep] = useState<File | null>(null);
  const [keo, setKeo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loi, setLoi] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const chon = (f: File | undefined) => {
    if (!f) return;
    setLoi('');
    setTep(f);
  };
  const tha = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setKeo(false);
    chon(e.dataTransfer.files?.[0]);
  };

  async function gui(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!tep) return setLoi('Hãy chọn tệp cần tải lên.');
    if (!thuMuc.trim()) return setLoi('Hãy nhập hoặc chọn thư mục.');
    setBusy(true);
    setLoi('');
    try {
      const form = new FormData();
      form.append('folder', thuMuc.trim());
      form.append('file', tep);
      await onXong(await postForm<TourFile>(ENDPOINT, form));
    } catch (err) {
      setLoi(loiCua(err));
    } finally {
      setBusy(false);
    }
  }

  const loai = tep ? kind(tep.type) : null;
  return (
    <form className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4" onSubmit={(event) => void gui(event)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Tải tệp lên kho</h2>
        <button type="button" className="btn btn-secondary btn-icon" aria-label="Đóng tải lên" onClick={onClose} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      <input ref={input} type="file" accept={NHAN} className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { chon(e.target.files?.[0]); e.target.value = ''; }} />

      {tep && loai ? (
        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-page p-3">
          <span className={`grid size-12 shrink-0 place-items-center rounded-lg ${MAU[loai]}`}><IconLoai loai={loai} /></span>
          <span className="min-w-0 flex-1">
            <strong className="block truncate text-sm" title={tep.name}>{tep.name}</strong>
            <span className="text-xs text-muted">{loai} · {size(tep.size)}</span>
          </span>
          <button type="button" className="btn btn-secondary btn-sm min-h-11" disabled={busy} onClick={() => input.current?.click()}>Đổi tệp</button>
        </div>
      ) : (
        <label
          onDragOver={(e) => { e.preventDefault(); setKeo(true); }}
          onDragLeave={() => setKeo(false)}
          onDrop={tha}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
          onClick={(e) => { e.preventDefault(); input.current?.click(); }}
          tabIndex={0}
          role="button"
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-visible:outline-2 focus-visible:outline-brand ${keo ? 'border-brand bg-brand-soft' : 'border-line bg-page hover:border-muted'}`}>
          <span className="grid size-12 place-items-center rounded-full bg-brand-soft text-brand-text">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
          </span>
          <span className="text-sm"><strong className="text-brand-text">Bấm để chọn tệp</strong> hoặc kéo thả vào đây</span>
          <span className="text-xs text-muted">Ảnh JPG, PNG, WebP tối đa 10 MB · PDF, MP4 tối đa 20 MB</span>
        </label>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="kho-thu-muc" className="text-sm font-medium">Thư mục</label>
        <input id="kho-thu-muc" className={inputClass} list="tour-library-folders" value={thuMuc} maxLength={310}
          onChange={(e) => setThuMuc(e.target.value)} placeholder="Chọn thư mục có sẵn hoặc gõ tên mới, ví dụ Tour Nhật Bản" disabled={busy} />
        <datalist id="tour-library-folders">{folders.map((item) => <option key={item} value={item} />)}</datalist>
        {folders.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {folders.slice(0, 12).map((item) => (
              <button key={item} type="button" disabled={busy} onClick={() => setThuMuc(item)} title={item}
                className={`max-w-[12rem] shrink-0 truncate rounded-full border px-3 py-1.5 text-xs ${thuMuc === item ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-page text-muted hover:border-muted'}`}>
                {item}
              </button>
            ))}
          </div>
        )}
        <span className="text-xs text-muted">Gõ tên mới để tạo thư mục. Dùng dấu "/" để tạo thư mục con, ví dụ Tour Nhật Bản / Lịch khởi hành.</span>
      </div>

      <ErrorText>{loi}</ErrorText>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={secondaryClass} onClick={onClose} disabled={busy}>Huỷ</button>
        <button type="submit" className={primaryClass} disabled={busy || !tep || !thuMuc.trim()}>{busy ? 'Đang tải lên…' : 'Lưu vào kho'}</button>
      </div>
    </form>
  );
}
