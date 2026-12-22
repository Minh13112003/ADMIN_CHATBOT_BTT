import { useState } from 'react';
import useSWR from 'swr';
import { fetcher, patch, postForm, linkTep, loiCua } from '@/lib/api';
import { DatePicker } from '@/components/DatePicker';
import { MobileHomePreview } from '@/components/MobileHomePreview';

type ManualTour = { tourKey?: string; image?: string; name: string; code: string; link: string; enabled: boolean };
type Tile = { sourceMode?: string; tours?: ManualTour[]; label: string; categoryId: number; image: string; enabled: boolean; start?: string; end?: string };
type Appearance = { logo: string; customCategories: boolean; categories: Tile[]; banners: Tile[] };
type Category = { id: number; name: string };
const imageUrl = (image: string) => image.startsWith('builtin:') ? '/mobile-preview/' + image.slice(8) : image.startsWith('/') ? linkTep(image) : image;
const button = 'rounded-lg border border-line bg-surface px-3 py-2 text-sm hover:border-brand disabled:opacity-50';

function ImageField({ value, change }: { value: string; change: (v: string) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setBusy(true); setError('');
    try {
      const form = new FormData(); form.append('file', file);
      change((await postForm<{ image: string }>('/mobile-appearance/images', form)).image);
    } catch (e) { setError(loiCua(e)); } finally { setBusy(false); }
  }
  return <div className="flex flex-wrap items-center gap-2">
    {value && <img src={imageUrl(value)} alt="" className="h-14 w-24 rounded-lg object-contain bg-fill" />}
    <input aria-label="Đường dẫn ảnh" className="min-w-0 flex-1" placeholder="https://..." value={value} onChange={e => change(e.target.value)} />
    <label className={button}>{busy ? 'Đang tải...' : 'Tải ảnh'}<input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ''; }} /></label>
    {error && <span role="alert" className="text-sm text-red-500">{error}</span>}
  </div>;
}

function TourLookup({ tours, change }: { tours: ManualTour[]; change: (value: ManualTour[]) => void }) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const { data, error, isLoading } = useSWR<ManualTour[]>(query ? '/mobile-appearance/tour-search?q=' + encodeURIComponent(query) : null, fetcher);
  return <div className="space-y-3">
    <div className="flex gap-2">
      <input aria-label="Tên, mã hoặc link tour" className="min-w-0 flex-1" placeholder="Nhập tên, mã hoặc link tour" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setQuery(input.trim());}}}/>
      <button type="button" className={button} disabled={input.trim().length<2 || tours.length>=50} onClick={()=>setQuery(input.trim())}>Tra cứu</button>
    </div>
    {isLoading && <p className="text-sm text-muted">Đang tra cứu danh mục tour website...</p>}
    {error && <p role="alert" className="text-sm text-red-500">{loiCua(error)}</p>}
    {data && !data.length && <p className="text-sm text-muted">Không tìm thấy tour. Thử tên ngắn hơn hoặc mã tour.</p>}
    {data?.map(tour=>{
      const added = tours.some(t=>t.tourKey===tour.tourKey);
      return <div key={tour.tourKey} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2">
        {tour.image&&<img src={imageUrl(tour.image)} alt="" className="size-14 rounded-md object-cover"/>}
        <div className="min-w-0 flex-1"><strong className="block text-sm">{tour.name}</strong><span className="text-xs text-muted">{tour.code || 'Chưa có mã khởi hành'}</span></div>
        <button type="button" className={button} disabled={added || tours.length>=50} onClick={()=>change([...tours,tour])}>{added?'Đã thêm':'Chọn tour'}</button>
      </div>;
    })}
  </div>;
}

export default function MobileAppearancePage() {
  const { data, error, mutate } = useSWR<{draft: Appearance; published: Appearance}>('/mobile-appearance', fetcher);
  const catalog = useSWR<Category[]>('/mobile-appearance/categories', fetcher);
  const [edited, setEdited] = useState<Appearance | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [expanded, setExpanded] = useState('');
  const draft = edited ?? data?.draft;
  if (!draft) return <main className="p-6">{error ? loiCua(error) : 'Đang tải cấu hình...'}</main>;
  const change = (v: Partial<Appearance>) => setEdited(d => ({ ...(d ?? draft), ...v }));
  const changeTile = (key: 'categories' | 'banners', index: number, v: Partial<Tile>) =>
    setEdited(d => { const current = d ?? draft; return { ...current, [key]: current[key].map((t, i) => i === index ? {...t, ...v} : t) }; });
  async function save(action: 'draft' | 'publish') {
    setBusy(true); setMessage('');
    try { await patch('/mobile-appearance/' + action, draft); await mutate(); setEdited(null); setMessage(action === 'publish' ? 'Đã xuất bản giao diện Mobile.' : 'Đã lưu bản nháp.'); }
    catch (e) { setMessage(loiCua(e)); } finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-[1400px] p-4 sm:p-6 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-bold">Quản lý giao diện Mobile</h1><p className="text-sm text-muted">Cấu hình trang chủ ứng dụng Android và iOS.</p></div>
      <div className="flex gap-2"><button className={button} disabled={busy} onClick={() => save('draft')}>Lưu bản nháp</button><button className="rounded-lg bg-brand px-4 py-2 text-white font-semibold disabled:opacity-50" disabled={busy} onClick={() => save('publish')}>Xuất bản</button></div>
    </div>
    {message && <p role="status" className="rounded-lg border border-line bg-surface p-3">{message}</p>}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <section className="rounded-xl border border-line bg-surface p-4 space-y-3"><h2 className="font-bold">Logo trang chủ</h2><ImageField value={draft.logo} change={logo => change({logo})} /><p className="text-xs text-muted">Để trống để dùng logo mặc định.</p></section>
        <p className="text-sm text-muted">Danh mục hiện có lấy từ Mobile. Có thể đổi ảnh, tên, tắt, xóa hoặc thêm tour riêng. Thay đổi có hiệu lực sau khi xuất bản.</p>
        <button className={button} onClick={() => catalog.mutate()}>Tải lại danh mục website</button>
        {catalog.error && <p className="text-sm text-muted">Chưa tải được danh mục website. Có thể tải lại.</p>}
        {(['categories', 'banners'] as const).map(key => <section key={key} className="rounded-xl border border-line bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-bold">{key === 'categories' ? 'Biểu tượng danh mục tour' : 'Banner quảng bá'}</h2><button className={button} disabled={draft[key].length >= (key === 'categories' ? 30 : 10)} onClick={() => { setExpanded(key+':'+draft[key].length); change({[key]: [...draft[key], { label: 'Danh mục mới', categoryId: 0, image: '', enabled: true, tours: [] }]}); }}>Thêm</button></div>
          {draft[key].map((tile, i) => <div key={i} className="rounded-lg border border-line p-3 space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              {tile.image && <img src={imageUrl(tile.image)} alt="" className="size-12 rounded-lg object-contain bg-fill"/>}
              <div className="min-w-[100px] flex-1"><strong className="block text-sm break-words">{tile.label}</strong>{key==='categories' && <span className="text-xs text-muted">{tile.tours?.length??0} tour đã thêm</span>}</div>
              <label className="flex gap-1 items-center text-sm"><input type="checkbox" checked={tile.enabled} onChange={e => changeTile(key,i,{enabled:e.target.checked})} /> Hiển thị</label>
              <button type="button" className={button} aria-expanded={expanded===key+':'+i} onClick={()=>setExpanded(expanded===key+':'+i?'':key+':'+i)}>{expanded===key+':'+i?'Thu gọn':'Sửa'}</button>
              {[-1,1].map(step => <button key={step} className={button} disabled={i+step<0 || i+step>=draft[key].length} onClick={() => { const list = [...draft[key]]; [list[i],list[i+step]]=[list[i+step],list[i]]; change({[key]: list}); setExpanded(''); }}>{step<0?'Lên':'Xuống'}</button>)}
              <button className={button} onClick={() => {change({[key]:draft[key].filter((_,j)=>j!==i)});setExpanded('');}}>Xóa</button>
            </div>
            {expanded===key+':'+i && <>
            <label className="block text-sm">Tên hiển thị<input className="block w-full" value={tile.label} maxLength={100} onChange={e=>changeTile(key,i,{label:e.target.value})}/></label>
            <label className="block text-sm">Danh mục website<select className="block w-full" value={tile.categoryId} onChange={e=>{const id=Number(e.target.value); changeTile(key,i,{categoryId:id});}}>
              <option value={0}>{tile.sourceMode ? 'Danh mục gốc của Mobile' : 'Chỉ dùng tour đã thêm'}</option>
              {tile.categoryId>0 && !catalog.data?.some(c=>c.id===tile.categoryId)&&<option value={tile.categoryId}>{tile.label} ({tile.categoryId})</option>}
              {catalog.data?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
            <ImageField value={tile.image} change={image=>changeTile(key,i,{image})}/>
            {key === 'categories' && <div className="rounded-lg border border-line bg-fill p-3 space-y-3">
              <h3 className="font-bold text-sm">Tour đã thêm ({tile.tours?.length ?? 0})</h3>
              <TourLookup key={key+':'+i} tours={tile.tours??[]} change={tours=>changeTile(key,i,{tours})}/>
              {(tile.tours??[]).map((tour,j)=>(
                <div key={tour.tourKey??j} className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-3">
                  {tour.image&&<img src={imageUrl(tour.image)} alt="" className="size-12 rounded-md object-cover"/>}
                  <div className="flex-1 min-w-[140px]"><strong className="block text-sm">{tour.name}</strong><span className="text-xs text-muted">{tour.code}</span></div>
                  <label className="flex gap-2 items-center"><input type="checkbox" checked={tour.enabled} onChange={e=>changeTile(key,i,{tours:(tile.tours??[]).map((t,k)=>k===j?{...t,enabled:e.target.checked}:t)})}/> Hiển thị tour</label>
                  <button type="button" className={button} onClick={()=>changeTile(key,i,{tours:(tile.tours??[]).filter((_,k)=>k!==j)})}>Xóa tour</button>
                </div>
              ))}
            </div>}

            <div className="grid grid-cols-2 gap-2"><div><div className="text-xs text-muted mb-1">Từ ngày</div><DatePicker label="Từ ngày" value={tile.start??''} onChange={start=>changeTile(key,i,{start:start||undefined})} max={tile.end}/></div><div><div className="text-xs text-muted mb-1">Đến ngày</div><DatePicker label="Đến ngày" value={tile.end??''} onChange={end=>changeTile(key,i,{end:end||undefined})} min={tile.start}/></div></div>
            </>}
          </div>)}
        </section>)}
      </div>
      <aside className="rounded-2xl border border-line bg-surface p-3 min-w-0 self-start lg:sticky lg:top-4">
        <MobileHomePreview appearance={draft} imageUrl={imageUrl} />
      </aside>
    </div>
  </main>;
}
