import { useRef, useState } from 'react';
import { postForm, loiCua } from '@/lib/api';
import { DatePicker } from '@/components/DatePicker';
import { DeleteButton, Field, Switch, inputClass } from '@/components/ui';
import { TourAdder } from './TourAdder';
import { imageUrl, loiTile, type Tile, type WebCategory } from './types';

/** Ô ảnh: xem trước, tải ảnh lên (backend chuyển PNG, tối đa 1200 px) hoặc dán link https. */
export function ImageField({ value, change, shape = 'circle', label }: { value: string; change: (v: string) => void; shape?: 'circle' | 'wide' | 'logo'; label: string }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  async function upload(f: File) {
    if (f.size > 5 * 1024 * 1024) return setError('Ảnh tối đa 5 MB');
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', f);
      change((await postForm<{ image: string }>('/mobile-appearance/images', form)).image);
    } catch (e) {
      setError(loiCua(e));
    } finally {
      setBusy(false);
    }
  }
  const box = shape === 'circle' ? 'size-24 rounded-full border-2 border-brand' : shape === 'wide' ? 'aspect-[2/1] w-48 rounded-xl border border-line' : 'h-16 w-44 rounded-xl border border-line bg-[#D0021B]';
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => file.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void upload(f); }}
          className={`group relative grid shrink-0 place-items-center overflow-hidden bg-fill ${box}`}
          aria-label={value ? 'Đổi ảnh' : 'Tải ảnh lên'}
        >
          {value ? <img src={imageUrl(value)} alt="" className={`size-full ${shape === 'wide' ? 'object-cover' : 'object-contain p-1'}`} /> : <span className="px-2 text-center text-xs text-muted">Bấm hoặc kéo ảnh vào</span>}
          <span className="absolute inset-0 grid place-items-center bg-black/50 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{busy ? 'Đang tải...' : 'Đổi ảnh'}</span>
        </button>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => file.current?.click()}>{busy ? 'Đang tải...' : value ? 'Đổi ảnh' : 'Tải ảnh lên'}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowLink((v) => !v)}>Dán link ảnh</button>
            {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => change('')}>Bỏ ảnh</button>}
          </div>
          <span className="text-xs text-muted">JPG, PNG, WebP tối đa 5 MB. {shape === 'circle' ? 'Nên dùng ảnh vuông.' : shape === 'wide' ? 'Tỷ lệ 2:1, ví dụ 1200 × 600.' : 'Nền trong suốt, chữ trắng.'}</span>
        </div>
      </div>
      {showLink && <input aria-label="Link ảnh" className={inputClass} placeholder="https://..." value={value.startsWith('https://') ? value : ''} onChange={(e) => change(e.target.value.trim())} />}
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ''; }} />
      {error && <p role="alert" className="text-sm font-medium text-brand-text">{error}</p>}
    </div>
  );
}

export function TileEditor({
  kind,
  tile,
  web,
  webError,
  reloadWeb,
  change,
  remove,
  onPreviewTour,
}: {
  kind: 'categories' | 'banners';
  tile: Tile;
  web?: WebCategory[];
  webError?: unknown;
  reloadWeb: () => void;
  change: (v: Partial<Tile>) => void;
  remove: () => void;
  onPreviewTour: (key: string) => void;
}) {
  const loi = loiTile(tile);
  const source = tile.categoryId > 0 ? String(tile.categoryId) : '0';
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">Thông tin</h3>
          <label className="flex items-center gap-2 text-sm">
            {tile.enabled ? 'Đang hiện' : 'Đang ẩn'}
            <Switch checked={tile.enabled} label="Hiện trong app" onChange={(enabled) => change({ enabled })} />
          </label>
        </div>
        <ImageField label={kind === 'categories' ? 'Ảnh biểu tượng' : 'Ảnh banner'} shape={kind === 'categories' ? 'circle' : 'wide'} value={tile.image} change={(image) => change({ image })} />
        <Field label="Tên hiển thị">
          <input className={inputClass} value={tile.label} maxLength={100} onChange={(e) => change({ label: e.target.value })} placeholder="Ví dụ TOUR TẾT 2027" />
        </Field>
        {kind === 'banners' ? (
          <>
            <Field label="Bấm banner thì mở">
              <select className={inputClass} value={source} onChange={(e) => change({ categoryId: Number(e.target.value) })}>
                <option value="0">Không mở danh mục nào</option>
                {tile.categoryId > 0 && !web?.some((c) => c.id === tile.categoryId) && <option value={tile.categoryId}>{tile.label} (mã {tile.categoryId})</option>}
                {web?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            {webError ? (
              <p className="-mt-2 text-xs text-muted">
                Chưa tải được danh mục website. <button type="button" className="font-semibold text-brand-text underline" onClick={reloadWeb}>Tải lại</button>
              </p>
            ) : !web ? <p className="-mt-2 text-xs text-muted">Đang tải danh mục website...</p> : null}
          </>
        ) : tile.categoryId > 0 ? (
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
            Danh mục này đang tự lấy thêm tour từ mục “{web?.find((c) => c.id === tile.categoryId)?.name ?? `mã ${tile.categoryId}`}” trên website.
            <button type="button" className="min-h-[44px] font-semibold text-brand-text underline" onClick={() => change({ categoryId: 0 })}>Bỏ, chỉ dùng tour tự thêm</button>
          </p>
        ) : tile.sourceMode ? (
          <p className="text-xs text-muted">Danh mục có sẵn của app: tự hiện tour theo website, cộng thêm các tour bạn thêm bên dưới.</p>
        ) : null}
      </section>

      {kind === 'categories' && (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          <div>
            <h3 className="font-semibold">Tour trong danh mục</h3>
            <p className="text-xs text-muted">Thêm bằng tên (có gợi ý), mã tour hoặc link trên benthanhtourist.com. Bấm tên tour để xem trong khung iPhone.</p>
          </div>
          <TourAdder tours={tile.tours ?? []} change={(tours) => change({ tours })} onPreview={onPreviewTour} />
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <div>
          <h3 className="font-semibold">Lịch hiển thị</h3>
          <p className="text-xs text-muted">Để trống là hiện mãi. Tính theo giờ Việt Nam, gồm cả ngày đầu và ngày cuối.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 text-sm font-medium">Từ ngày<DatePicker label="Từ ngày" value={tile.start ?? ''} onChange={(start) => change({ start: start || undefined })} max={tile.end} /></div>
          <div className="flex flex-col gap-1.5 text-sm font-medium">Đến ngày<DatePicker label="Đến ngày" value={tile.end ?? ''} onChange={(end) => change({ end: end || undefined })} min={tile.start} /></div>
        </div>
      </section>

      {loi && <p role="alert" className="rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-sm font-medium text-brand-text">Chưa xuất bản được: {loi.toLowerCase()}.</p>}
      <div className="flex justify-end">
        <DeleteButton label={kind === 'categories' ? 'Xoá danh mục này' : 'Xoá banner này'} onConfirm={remove} />
      </div>
    </div>
  );
}
