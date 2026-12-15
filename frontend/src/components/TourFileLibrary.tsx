import { useState, type FormEvent } from 'react';
import useSWR from 'swr';
import { Icon } from '@/components/icons';
import { ErrorText, inputClass, primaryClass, secondaryClass } from '@/components/ui';
import { fetcher, linkTep, loiCua, postForm } from '@/lib/api';

export type TourFile = {
  id: string;
  name: string;
  folder: string;
  type: string;
  size: number;
  createdAt: string;
};

const ENDPOINT = '/tour-library';
const kind = (file: TourFile) => file.type.startsWith('video/') ? 'Video' : file.type.startsWith('image/') ? 'Ảnh' : 'PDF';
const size = (bytes: number) => bytes < 1024 * 1024
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${(bytes / (1024 * 1024)).toLocaleString('vi', { maximumFractionDigits: 1 })} MB`;
const normalized = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();

export function TourFileLibrary({ onSelect }: { onSelect?: (file: TourFile) => void }) {
  const { data, error, isLoading, mutate } = useSWR<TourFile[]>(ENDPOINT, fetcher);
  const [folder, setFolder] = useState('');
  const [query, setQuery] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [notice, setNotice] = useState('');
  const folders = [...new Set((data ?? []).map((file) => file.folder))].sort((a, b) => a.localeCompare(b, 'vi'));
  const files = (data ?? []).filter((file) =>
    (!folder || file.folder === folder) && normalized(`${file.name} ${file.folder} ${kind(file)}`).includes(normalized(query)));

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setUploadError('');
    setNotice('');
    try {
      const file = await postForm<TourFile>(ENDPOINT, new FormData(event.currentTarget));
      await mutate((current) => [file, ...(current ?? []).filter((item) => item.id !== file.id)], { revalidate: true, rollbackOnError: false });
      setFolder(file.folder);
      setQuery('');
      setShowUpload(false);
      setNotice(`Đã lưu ${file.name}`);
    } catch (err) {
      setUploadError(loiCua(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <input type="search" className={`${inputClass} min-w-0 flex-1`} aria-label="Tìm tệp trong kho"
          placeholder="Tìm theo tên, loại tệp hoặc thư mục…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="button" className={primaryClass} disabled={busy}
          aria-expanded={showUpload} onClick={() => { setShowUpload(!showUpload); setUploadError(''); }}>
          {showUpload ? 'Đóng tải lên' : 'Tải tệp lên'}
        </button>
      </div>
      {showUpload && (
        <form className="grid gap-3 rounded-xl border border-line bg-fill p-3" onSubmit={(event) => void upload(event)}>
          <label className="grid gap-1 text-sm">Thư mục
            <input className={inputClass} name="folder" list="tour-library-folders" required defaultValue={folder} maxLength={310}
              placeholder="Ví dụ Tour Nhật Bản / Lịch khởi hành" disabled={busy} />
            <datalist id="tour-library-folders">{folders.map((item) => <option key={item} value={item} />)}</datalist>
          </label>
          <label className="grid gap-1 text-sm">Tệp cần tải lên
            <input className={inputClass} type="file" name="file" required disabled={busy}
              accept=".jpg,.jpeg,.png,.webp,.pdf,.mp4" />
          </label>
          <p className="text-xs text-muted">Ảnh JPG, PNG, WebP tối đa 10 MB. PDF và MP4 tối đa 20 MB. Thư mục mới được tạo khi lưu tệp đầu tiên.</p>
          <ErrorText>{uploadError}</ErrorText>
          <button className={`${primaryClass} justify-self-start`} disabled={busy}>{busy ? 'Đang tải lên…' : 'Lưu vào kho'}</button>
        </form>
      )}
      {notice && <p role="status" className="break-words text-sm text-green-ink">{notice}</p>}
      <label className="flex flex-wrap items-center gap-2 text-sm">
        Thư mục
        <select className={`${inputClass} min-w-0 max-w-full`} value={folder} onChange={(event) => setFolder(event.target.value)}>
          <option value="">Tất cả thư mục</option>
          {folders.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      {isLoading && <p role="status" className="text-sm text-muted">Đang tải kho tài liệu…</p>}
      {error && <div><ErrorText>{loiCua(error)}</ErrorText><button className={secondaryClass} type="button" onClick={() => void mutate()}>Thử lại</button></div>}
      {data && !files.length && <p className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">
        {data.length ? 'Không tìm thấy tệp phù hợp.' : 'Kho chưa có tệp. Bấm Tải tệp lên để thêm tài liệu đầu tiên.'}
      </p>}
      <ul className="space-y-2">
        {files.map((file) => {
          const url = linkTep(`${ENDPOINT}/${file.id}/content`);
          return (
            <li key={file.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3">
              <Icon name="receipt" size={20} className="shrink-0 text-brand-text" />
              <div className="min-w-0 flex-1">
                <strong className="block break-words text-sm">{file.name}</strong>
                <span className="block break-words text-xs text-muted">{file.folder}</span>
                <span className="text-xs text-muted">{kind(file)} · {size(file.size)}</span>
              </div>
              <a href={url} target="_blank" rel="noopener noreferrer" className={secondaryClass}>Xem</a>
              {onSelect ? (
                <button type="button" className={primaryClass} onClick={() => onSelect(file)}>Chọn</button>
              ) : <a href={url + '?download=1'} className={secondaryClass}>Tải xuống</a>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
