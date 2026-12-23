import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { fetcher, patch, loiCua } from '@/lib/api';
import { MobileHomePreview, type PreviewFocus } from '@/components/MobileHomePreview';
import { Modal, Segmented, Switch, UnderlineTabs, IconPlus } from '@/components/ui';
import { ImageField, TileEditor } from '@/components/mobile/TileEditor';
import { IconBtn } from '@/components/mobile/TourAdder';
import { imageUrl, loiTile, moTaNguon, ngayVN, MAX_BANNERS, MAX_CATEGORIES, type Appearance, type Tile, type WebCategory } from '@/components/mobile/types';

type Group = 'categories' | 'banners';
type TabKey = Group | 'logo';
const TEN: Record<Group, { one: string; all: string; max: number }> = {
  categories: { one: 'danh mục', all: 'Tất cả danh mục', max: MAX_CATEGORIES },
  banners: { one: 'banner', all: 'Tất cả banner', max: MAX_BANNERS },
};

function lich(tile: Tile) {
  if (!tile.start && !tile.end) return '';
  return `${tile.start ? ngayVN(tile.start) : '...'} – ${tile.end ? ngayVN(tile.end) : '...'}`;
}

export default function MobileAppearancePage() {
  const { data, error, mutate } = useSWR<{ draft: Appearance; published: Appearance; changed?: boolean }>('/mobile-appearance', fetcher, { revalidateOnFocus: false });
  const web = useSWR<WebCategory[]>('/mobile-appearance/categories', fetcher, { revalidateOnFocus: false, shouldRetryOnError: false });
  const [edited, setEdited] = useState<Appearance | null>(null);
  const [busy, setBusy] = useState<'' | 'draft' | 'publish'>('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<TabKey>('categories');
  const [sel, setSel] = useState<number | null>(null);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [zoom, setZoom] = useState(false);
  const [focus, setFocus] = useState<(PreviewFocus & { nonce: number }) | undefined>();

  const draft = edited ?? data?.draft;
  const dirty = !!edited && !!data && JSON.stringify(edited) !== JSON.stringify(data.draft);

  // Còn thay đổi chưa lưu thì trình duyệt hỏi trước khi đóng / tải lại trang.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  useEffect(() => {
    if (!message?.ok) return;
    const t = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(t);
  }, [message]);

  if (!draft) {
    return (
      <main className="p-6">
        {error ? <p role="alert" className="text-brand-text">{loiCua(error)} <button type="button" className="font-semibold underline" onClick={() => mutate()}>Thử lại</button></p> : <p className="text-muted">Đang tải cấu hình giao diện Mobile...</p>}
      </main>
    );
  }

  const show = (f: PreviewFocus) => setFocus({ ...f, nonce: Date.now() });
  const change = (v: Partial<Appearance>) => setEdited((d) => ({ ...(d ?? draft), ...v }));
  const changeTile = (g: Group, i: number, v: Partial<Tile>) => setEdited((d) => { const c = d ?? draft; return { ...c, [g]: c[g].map((t, k) => (k === i ? { ...t, ...v } : t)) }; });
  const move = (g: Group, i: number, step: number) => { const list = [...draft[g]]; [list[i], list[i + step]] = [list[i + step], list[i]]; change({ [g]: list }); };
  const remove = (g: Group, i: number) => { change({ [g]: draft[g].filter((_, k) => k !== i) }); setSel(null); show({ kind: 'home' }); };
  const add = (g: Group) => {
    const tile: Tile = { label: g === 'categories' ? 'Danh mục mới' : 'Banner mới', categoryId: 0, image: '', enabled: true, ...(g === 'categories' ? { tours: [] } : {}) };
    change({ [g]: [...draft[g], tile] });
    setSel(draft[g].length);
    if (g === 'categories') show({ kind: 'category', index: draft[g].length });
  };
  const open = (g: Group, i: number) => { setSel(i); show(g === 'categories' ? { kind: 'category', index: i } : { kind: 'home' }); };

  async function save(action: 'draft' | 'publish') {
    if (!draft) return;
    if (action === 'publish') {
      for (const g of ['categories', 'banners'] as const) {
        const i = draft[g].findIndex((t) => loiTile(t));
        if (i >= 0) {
          setTab(g); setSel(i); setView('edit');
          setMessage({ ok: false, text: `Chưa xuất bản được: ${TEN[g].one} "${draft[g][i].label || 'chưa có tên'}" ${loiTile(draft[g][i]).toLowerCase()}.` });
          return;
        }
      }
    }
    setBusy(action); setMessage(null);
    try {
      await patch('/mobile-appearance/' + action, draft);
      await mutate();
      setEdited(null);
      setMessage({ ok: true, text: action === 'publish' ? 'Đã xuất bản. App sẽ thấy giao diện mới ở lần mở sau.' : 'Đã lưu bản nháp. App chưa thấy cho tới khi xuất bản.' });
    } catch (e) {
      setMessage({ ok: false, text: loiCua(e) });
    } finally {
      setBusy('');
    }
  }

  const trangThai = dirty ? { text: 'Có thay đổi chưa lưu', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' } : data?.changed ? { text: 'Bản nháp chưa xuất bản', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' } : { text: 'Khớp với app', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };

  const list = (g: Group) => (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{g === 'categories' ? 'Vòng tròn trượt ngang ở trang chủ app. Bấm một danh mục để đổi tên, ảnh, thêm tour.' : 'Ảnh lớn trượt ngang dưới danh mục. Bấm banner mở danh mục website đã chọn.'}</p>
        <button type="button" className="btn btn-primary btn-sm" disabled={draft[g].length >= TEN[g].max} onClick={() => add(g)}><IconPlus />Thêm {TEN[g].one}</button>
      </div>
      {!draft[g].length ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">Chưa có {TEN[g].one} nào. Bấm "Thêm {TEN[g].one}" để tạo.</div>
      ) : (
        <ul className="flex flex-col gap-2">
          {draft[g].map((t, i) => {
            const loi = loiTile(t);
            return (
              <li key={i} className={`flex items-center gap-3 rounded-xl border bg-surface p-2.5 pr-1.5 transition-colors hover:border-brand/50 ${loi ? 'border-brand/40' : 'border-line'} ${t.enabled ? '' : 'opacity-70'}`}>
                <button type="button" onClick={() => open(g, i)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className={`grid shrink-0 place-items-center overflow-hidden bg-fill ${g === 'categories' ? 'size-14 rounded-full border-2 border-brand' : 'h-12 w-24 rounded-lg border border-line'}`}>
                    {t.image ? <img src={imageUrl(t.image)} alt="" className={`size-full ${g === 'categories' ? 'object-contain p-0.5' : 'object-cover'}`} /> : <span className="text-[10px] text-muted">Chưa có ảnh</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <strong className="truncate text-sm">{t.label || 'Chưa có tên'}</strong>
                      {!t.enabled && <span className="rounded bg-fill px-1.5 py-0.5 text-[11px] font-semibold text-muted">Đang ẩn</span>}
                      {lich(t) && <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">{lich(t)}</span>}
                      {loi && <span className="rounded bg-brand/10 px-1.5 py-0.5 text-[11px] font-semibold text-brand-text">{loi}</span>}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {g === 'categories' && `${t.tours?.length ?? 0} tour tự thêm · `}{moTaNguon(t, web.data)}
                    </span>
                  </span>
                </button>
                <Switch checked={t.enabled} label={`Hiện ${t.label}`} onChange={(enabled) => changeTile(g, i, { enabled })} />
                <div className="flex max-sm:flex-col">
                  <IconBtn label="Đưa lên" disabled={i === 0} onClick={() => move(g, i, -1)}><path d="m18 15-6-6-6 6" /></IconBtn>
                  <IconBtn label="Đưa xuống" disabled={i === draft[g].length - 1} onClick={() => move(g, i, 1)}><path d="m6 9 6 6 6-6" /></IconBtn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const editor = (() => {
    if (tab === 'logo') {
      return (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          <ImageField label="Logo góc trên trang chủ" shape="logo" value={draft.logo} change={(logo) => { change({ logo }); show({ kind: 'home' }); }} />
          <p className="text-xs text-muted">Để trống thì app dùng logo mặc định BenThanh Tourist.</p>
        </section>
      );
    }
    const g = tab;
    if (sel !== null && draft[g][sel]) {
      const t = draft[g][sel];
      return (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-ghost btn-sm -ml-2" onClick={() => { setSel(null); show({ kind: 'home' }); }}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6" /></svg>
              {TEN[g].all}
            </button>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.label}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { show(g === 'categories' ? { kind: 'category', index: sel } : { kind: 'home' }); setView('preview'); }}>Xem trong iPhone</button>
          </div>
          <TileEditor
            kind={g}
            tile={t}
            web={web.data}
            webError={web.error}
            reloadWeb={() => web.mutate()}
            change={(v) => changeTile(g, sel, v)}
            remove={() => remove(g, sel)}
            onPreviewTour={(key) => { show({ kind: 'tour', key }); setView('preview'); }}
          />
        </div>
      );
    }
    return list(g);
  })();

  const preview = (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Xem trước trên iPhone</h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoom(true)}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
          Phóng to
        </button>
      </div>
      {!zoom && <MobileHomePreview appearance={draft} focus={focus} />}
    </div>
  );

  return (
    <main className="mx-auto flex max-w-[1400px] flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold">Giao diện Mobile</h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${trangThai.cls}`}>{trangThai.text}</span>
          </div>
          <p className="text-sm text-muted">Trang chủ app Android và iOS. Sửa xong bấm Xuất bản ở cuối trang thì khách mới thấy.</p>
        </div>
      </div>

      <div className="lg:hidden">
        <Segmented items={[{ key: 'edit', label: 'Chỉnh sửa' }, { key: 'preview', label: 'Xem trước iPhone' }]} value={view} onChange={setView} label="Chế độ" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,440px)]">
        <div className={`min-w-0 flex-col gap-4 ${view === 'edit' ? 'flex' : 'hidden lg:flex'}`}>
          <div>
            <UnderlineTabs
              label="Phần cần sửa"
              value={tab}
              onChange={(k) => { setTab(k); setSel(null); show({ kind: 'home' }); }}
              items={[
                { key: 'categories', label: <>Danh mục tour <span className="text-xs font-normal text-muted">{draft.categories.length}</span></> },
                { key: 'banners', label: <>Banner <span className="text-xs font-normal text-muted">{draft.banners.length}</span></> },
                { key: 'logo', label: 'Logo' },
              ]}
            />
          </div>
          {editor}
        </div>
        <aside className={`min-w-0 self-start lg:sticky lg:top-4 ${view === 'preview' ? 'block' : 'hidden lg:block'}`}>{preview}</aside>
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-2 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg border px-3 py-2 text-sm ${message.ok ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-brand/30 bg-brand/5 font-medium text-brand-text'}`}>{message.text}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className={`mr-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${trangThai.cls}`}>{trangThai.text}</span>
          {dirty && <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => { setEdited(null); setSel(null); }}>Bỏ thay đổi</button>}
          <button type="button" className="btn btn-secondary" disabled={!!busy || !dirty} onClick={() => save('draft')}>{busy === 'draft' ? 'Đang lưu...' : 'Lưu nháp'}</button>
          <button type="button" className="btn btn-primary" disabled={!!busy || (!dirty && !data?.changed)} onClick={() => save('publish')}>{busy === 'publish' ? 'Đang xuất bản...' : 'Xuất bản'}</button>
        </div>
      </div>

      {zoom && (
        <Modal title="Xem trước trên iPhone" subtitle="Bấm thử như trên điện thoại. Đặt tour, chatbot, gọi nhân viên bị khoá." onClose={() => setZoom(false)} width={560}>
          <MobileHomePreview appearance={draft} focus={focus} maxHeight={typeof window !== 'undefined' ? window.innerHeight - 220 : 800} />
        </Modal>
      )}
    </main>
  );
}
