import { useRef, useState } from 'react';

type Tile = { label: string; image: string; enabled: boolean; tours?: { name: string; code: string; link: string; image?: string; enabled: boolean }[] };
type Props = {
  appearance: { logo: string; customCategories: boolean; categories: Tile[]; banners: Tile[] };
  imageUrl: (image: string) => string;
};
const glyph = (code: number) => <span aria-hidden="true" className="mobile-ionicon">{String.fromCodePoint(code)}</span>;
const asset = (name: string) => '/mobile-preview/' + name;
const defaults = [
  ['TOUR OF THE YEAR 2026', 'tour_year_2026.png'],
  ['TOUR CAO CẤP', 'tour_cao_cap.png'],
  ['TOUR MICE', 'tour_mice.png'],
  ['TOUR MÙA THU - ĐÔNG', 'tour_mua_thu_dong.webp'],
  ['DU LỊCH XANH', 'tour_du_lich_xanh.png'],
  ['TOUR ĐỘC LẠ', 'tour_doc_la.webp'],
];

export function MobileHomePreview({ appearance, imageUrl }: Props) {
  const [dark, setDark] = useState(false);
  const [tab, setTab] = useState('Tổng quan');
  const [category, setCategory] = useState('');
  const [detail, setDetail] = useState('');
  const [query, setQuery] = useState('');
  const [historyTab, setHistoryTab] = useState('Lịch sử');
  const [dateMode, setDateMode] = useState('Ngày cụ thể');
  const [newsTab, setNewsTab] = useState('Tin công ty');
  const scroller = useRef<HTMLDivElement>(null);

  function navigate(next: string, selected = '') {
    setTab(next);
    setCategory(selected);
    setDetail('');
    setQuery('');
    scroller.current?.scrollTo({ top: 0 });
  }

  function openDetail(name: string) {
    setDetail(name);
    scroller.current?.scrollTo({ top: 0 });
  }
  const categories = [
    ...appearance.categories.filter(t => t.enabled).map(t => ({ label: t.label, src: t.image ? imageUrl(t.image) : '' })),
    ...(!appearance.customCategories ? defaults.map(([label, name]) => ({ label, src: asset(name) })) : []),
  ];
  const surface = dark ? 'bg-[#1e222b] border-[#334155]' : 'bg-white border-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const field = dark ? 'bg-[#292f3a] border-slate-700' : 'bg-slate-50 border-slate-200';
  const logo = appearance.logo ? imageUrl(appearance.logo) : asset('Logo_BTT-trimmed.png');
  const selectedTile = appearance.categories.find(t=>t.label===category);
  const addedTours = selectedTile?.tours?.filter(t=>t.enabled && t.name.trim()) ?? [];
  const sampleTours = (category ? [category, ...addedTours.map(t=>t.name)] : ['Tour du lịch trong nước', 'Tour du lịch quốc tế']).filter(name => name.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  const renderTour = (name: string) => { const selected=addedTours.find(t=>t.name===name); return <div key={name} className={`overflow-hidden rounded-xl border ${surface}`}>
    <div className={`flex h-[90px] items-center justify-center ${field} ${muted}`}>{selected?.image ? <img src={imageUrl(selected.image)} alt="" className="size-full object-cover"/> : "Ảnh tour"}</div>
    <div className="space-y-2 p-2"><strong>{name}</strong><div className={muted}>{selected?.code || "Ngày khởi hành · Giá tour"}</div><button type="button" onClick={() => openDetail(name)} className="ml-auto block w-fit rounded-md bg-[#D0021B] px-3 py-1.5 font-semibold text-white">Xem chi tiết</button></div>
  </div>; };
  const chip = (active: boolean) => `rounded-full border px-2 py-1 ${active ? 'bg-[#D0021B] border-[#D0021B] text-white' : surface}`;
  return <div className="space-y-3">
    <style>{'@font-face{font-family:MobileIonicons;src:url(/mobile-preview/Ionicons.ttf) format("truetype");font-display:block}.mobile-ionicon{font-family:MobileIonicons;font-weight:normal}'}</style>
    <div className="flex items-center justify-between gap-1">
      <h2 className="font-bold">Xem trước bản nháp</h2>
      <button type="button" className="rounded-md border border-line px-2 py-1 text-xs" onClick={() => setDark(v => !v)}>{dark ? 'Giao diện sáng' : 'Giao diện tối'}</button>
    </div>
    <p className="text-xs text-muted">Bản xem thử chỉ đọc · cuộn, chuyển tab và xem chi tiết bằng dữ liệu minh họa.</p>
    <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-[26px] border-[5px] border-[#252830] shadow-lg">
      <div className={`flex h-[540px] flex-col text-[10px] leading-tight ${dark ? 'bg-[#111318] text-slate-100' : 'bg-[#f1f5f9] text-slate-800'}`}>
        <header className={`shrink-0 text-white ${dark ? 'bg-[#1e222b]' : 'bg-[#D0021B]'}`}>
          <div className="flex items-center justify-between px-3 pt-2 text-[9px]"><span>9:41</span><span>••• ▰</span></div>
          {tab === 'Tổng quan' && !detail ? <div className="flex items-center justify-between px-3 pb-2 pt-1"><img src={logo} alt="BenThanh Tourist" className="h-9 w-[105px] object-contain object-left" /><button type="button" onClick={() => navigate('Thông báo')} aria-label="Xem thông báo" className="text-base">{glyph(62591)}</button></div> : <div className="rounded-b-[18px] bg-gradient-to-br from-[#b30014] to-[#5c000b] px-3 pb-4 pt-3"><div className="flex items-center gap-2">{detail && <button type="button" aria-label="Quay lại" onClick={() => {setDetail(''); scroller.current?.scrollTo({top:0});}} className="text-lg">{glyph(61993)}</button>}<strong className="text-[16px]">{detail ? 'Chi tiết tour' : tab === 'Lịch sử' ? 'Lịch sử đặt tour' : tab}</strong></div><div className="mt-1 text-[9px] text-white/80">{detail ? detail : tab === 'Du lịch' ? 'Khám phá hành trình của bạn' : tab === 'Thông báo' ? 'Tất cả đã đọc' : tab === 'Tài khoản' ? 'Quản lý thông tin cá nhân' : 'Theo dõi hành trình của bạn'}</div></div>}
        </header>
        <div ref={scroller} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] ${dark ? 'bg-gradient-to-b from-[#1e222b] to-[#111318]' : 'bg-gradient-to-b from-[#e0f2fe] to-[#f1f5f9]'}`} aria-label="Trang chủ Mobile xem trước" tabIndex={0}>
          {detail ? <div className="space-y-3 p-3">
            <div className={`flex h-32 items-center justify-center rounded-xl border ${surface} ${muted}`}>Ảnh tour</div>
            <h3 className="text-[16px] font-bold">{detail}</h3>
            <div className={`rounded-xl border p-3 space-y-2 ${surface}`}><strong>Ngày khởi hành</strong><div className={muted}>Lịch khởi hành minh họa</div><strong>Thông tin tour</strong><div className={muted}>Thời lượng · Điểm đến · Dịch vụ</div></div>
            <div className={`rounded-xl border p-3 space-y-2 ${surface}`}><strong>Chương trình tour</strong><p className={muted}>Ngày 1 — Khởi hành</p><p className={muted}>Ngày 2 — Tham quan</p><p className={muted}>Ngày 3 — Kết thúc hành trình</p></div>
            <div className={`rounded-xl border p-3 space-y-2 ${surface}`}><strong>Giá bao gồm / Chưa bao gồm</strong><p className={muted}>Thông tin minh họa</p></div>
          </div> : tab === 'Du lịch' ? <div className="space-y-3 p-3">
            <input aria-label="Tìm tour xem trước" type="search" placeholder="Bạn muốn tìm tour du lịch nào?" value={query} onChange={e=>setQuery(e.target.value)} className={`w-full rounded-lg border p-2 text-[10px] ${field}`}/>
            <div className="flex flex-wrap gap-1">{['Tất cả','Đang hot','Sắp khởi hành','Bán chạy'].map(label=><button type="button" key={label} className={chip((category||'Tất cả')===label)} onClick={()=>{setCategory(label==='Tất cả'?'':label);setQuery('');}}>{label}</button>)}</div>
            <div className={`rounded-lg border p-2 ${surface}`}>Danh mục: <select aria-label="Chọn danh mục xem trước" className="w-full bg-transparent" value={category} onChange={e=>{setCategory(e.target.value);setQuery('');}}><option value="">Tất cả</option>{[...new Set([category,...categories.map(t=>t.label)].filter(Boolean))].map(label=><option key={label} value={label}>{label}</option>)}</select></div>
            {sampleTours.length ? sampleTours.map(renderTour) : <p className={muted}>Không tìm thấy tour minh họa.</p>}
          </div> : tab === 'Lịch sử' ? <div className="space-y-3 p-3"><div className="flex gap-2">{['Lịch sử','Yêu thích'].map(label=><button key={label} type="button" className={chip(historyTab===label)} onClick={()=>setHistoryTab(label)}>{label}</button>)}</div><div className={`rounded-xl border p-5 text-center ${surface}`}><div className="text-2xl text-[#D0021B]">{glyph(62942)}</div><strong>{historyTab==='Lịch sử'?'Chưa có đơn đặt tour':'Chưa có tour yêu thích'}</strong><p className={`mt-2 ${muted}`}>Khám phá các tour du lịch</p><button type="button" className="mt-3 rounded-lg bg-[#D0021B] px-3 py-2 text-white" onClick={()=>navigate('Du lịch')}>Khám phá tour</button></div></div> : tab === 'Thông báo' ? <div className="p-3"><div className={`rounded-xl border p-5 text-center ${surface}`}><div className="text-2xl text-[#D0021B]">{glyph(62591)}</div><strong>Chưa có thông báo</strong><p className={`mt-2 ${muted}`}>Thông báo mới sẽ xuất hiện tại đây</p></div></div> : tab === 'Tài khoản' ? <div className="space-y-3 p-3">
            <div className={`rounded-xl border p-3 ${surface}`}><div className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-full bg-[#D0021B] font-bold text-white">Q</span><div><strong>Quý khách</strong><div className={muted}>Thành viên Đồng</div></div></div><div className="mt-3 grid grid-cols-3 text-center"><span>0<br/>Chuyến sắp đi</span><span>0<br/>Tour yêu thích</span><span>0<br/>Voucher</span></div></div>
            {[
              ['Tài khoản','Thông tin cá nhân','Thân nhân','Mật khẩu & mã PIN'],
              ['Hỗ trợ','Câu hỏi thường gặp'],
              ['Cài đặt','Điều khoản & chính sách','Về BenThanh Tourist'],
            ].map(([title,...rows])=><div key={title} className={`rounded-xl border p-3 ${surface}`}><h3 className="font-bold mb-2">{title}</h3>{rows.map(row=><div key={row} className="border-t border-current/10 py-2">{row}</div>)}</div>)}
            <button type="button" className={`w-full rounded-xl border p-3 text-left ${surface}`} onClick={()=>setDark(v=>!v)}>Giao diện {dark?'tối':'sáng'} · Đổi giao diện</button>
          </div> : <>
          <div className="px-4 pt-5">
            <div className="rounded-2xl bg-gradient-to-br from-[#c8650e] to-[#7a3208] p-3 text-[#fff0d0] shadow-md">
              <div className="flex items-center justify-between"><img src={asset('Logo_BTT-trimmed.png')} className="h-6 w-[74px] object-contain object-left" alt="BenThanh Tourist"/><span className="rounded-full border border-amber-200/40 bg-amber-200/20 px-2 py-1 font-bold">Đồng</span></div>
              <div className="mt-2 flex items-center justify-between"><div className="grid h-7 w-9 grid-cols-3 gap-px rounded-md border border-amber-100/70 bg-amber-200/60 p-1">{Array.from({length:9},(_,i)=><span key={i} className="rounded-[1px] border border-amber-900/40"/>)}</div><div className="text-right"><div className="text-[8px] font-bold tracking-wider text-amber-100/80">ĐIỂM TÍCH LŨY</div><strong className="text-[22px]">0</strong></div></div>
              <div className="mt-2 border-t border-amber-200/40 pt-1"><div className="text-[8px] tracking-wider text-amber-100/80">CHỦ THẺ</div><div className="text-[13px] font-extrabold tracking-wide">QUÝ KHÁCH</div><div className="mt-1 h-1 rounded-full bg-amber-200/40"/><div className="mt-1 flex justify-between text-[8px]"><span>0 điểm</span><span>↑ Bạc</span></div></div>
            </div>
            <p className={`mt-2 text-right text-[8px] font-semibold ${muted}`}>Nhấn để xem quyền lợi thành viên →</p>
          </div>
          <div className={`mx-3 mt-5 rounded-xl border p-2.5 shadow-sm ${surface}`}>
            <button type="button" onClick={()=>navigate("Du lịch")} className={`w-full rounded-lg border px-2 py-2.5 text-left ${field} ${muted}`}>{glyph(62819)} &nbsp; Bạn muốn tìm tour du lịch nào?</button>
            <div className="mt-3 font-bold">Chọn ngày du lịch / khởi hành</div>
            <div className="mt-1.5 flex text-center text-[12px] font-bold">{['Ngày cụ thể','Khoảng ngày'].map(label=><button type="button" key={label} onClick={()=>setDateMode(label)} className={`w-1/2 py-2 ${dateMode===label?'border-b-2 border-[#D0021B] text-[#D0021B]':muted}`}>{label}</button>)}</div>
            <div className={`my-2 rounded-lg border px-2 py-2.5 ${field} ${muted}`}>{glyph(61910)} &nbsp; {dateMode==='Ngày cụ thể'?'Chọn ngày khởi hành':'Từ ngày – Đến ngày'}</div>
            <button type="button" onClick={()=>navigate("Du lịch")} className="w-full rounded-lg bg-[#D0021B] py-2.5 text-center font-bold text-white">Tìm kiếm</button>
          </div>
          {categories.length > 0 && <div className="mt-4">
            <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] px-3 pb-1" aria-label="Danh mục tour">
              {categories.map((tile,i)=><button type="button" onClick={()=>navigate("Du lịch",tile.label)} key={i} className="w-[60px] shrink-0 text-center font-extrabold text-[8px]"><div className={`mx-auto mb-1 flex size-[49px] items-center justify-center overflow-hidden rounded-full border-[1.5px] border-[#D0021B] ${surface}`}>{tile.src ? <img src={tile.src} alt="" className="size-[45px] object-contain"/> : <span className={muted}>Ảnh</span>}</div>{tile.label}</button>)}
            </div>
            <div className="mx-auto mt-1 h-1 w-10 rounded-full bg-slate-400/40"><div className="h-full w-1/3 rounded-full bg-[#D0021B]"/></div>
          </div>}
          {appearance.banners.some(t=>t.enabled) && <div className="mt-3 flex gap-2 overflow-x-auto [scrollbar-width:none] px-3" aria-label="Banner quảng bá">{appearance.banners.filter(t=>t.enabled).map((t,i)=><button type="button" onClick={()=>navigate("Du lịch",t.label)} key={i} className={`aspect-[2/1] w-[190px] shrink-0 overflow-hidden rounded-lg ${surface}`}>{t.image ? <img src={imageUrl(t.image)} alt={t.label} className="size-full object-cover"/> : <div className="flex size-full items-center justify-center">{t.label}</div>}</button>)}</div>}
          {['Tour hot nhất','Tour sắp khởi hành'].map(title=><section key={title} className="mt-5 px-3"><div className="mb-2 flex items-center justify-between"><strong className="text-[13px]">{title}</strong><button type="button" onClick={()=>navigate('Du lịch',title)} className="text-[9px] font-bold text-[#D0021B]">Xem tất cả →</button></div>{renderTour('Tour du lịch')}</section>)}
          <section className="px-3 pb-7 pt-5"><strong className="text-[13px]">Tin tức & cẩm nang</strong><div className="mt-2 flex gap-2">{['Tin công ty','Cẩm nang du lịch'].map(label=><button key={label} type="button" onClick={()=>setNewsTab(label)} className={chip(newsTab===label)}>{label}</button>)}</div></section>
          </>}
        </div>
        <nav className={`flex shrink-0 gap-1 border-t p-1.5 text-center ${surface}`}>
          {[[62339,'Tổng quan'],[61874,'Du lịch'],[62942,'Lịch sử'],[62591,'Thông báo'],[62636,'Tài khoản']].map(([symbol,label])=><button type="button" key={label} aria-label={String(label)} aria-current={tab===label?"page":undefined} onClick={()=>navigate(String(label))} className={`flex h-8 items-center justify-center gap-1 rounded-xl ${tab===label?'flex-[2.1] bg-gradient-to-br from-[#F0323F] to-[#B8001A] text-white font-bold':'flex-1 '+muted}`}><span className="text-[16px] leading-none">{glyph(Number(symbol))}</span>{tab===label && <span className="text-[8px]">{label}</span>}</button>)}
        </nav>
      </div>
    </div>
    <p className="text-xs text-muted">Dữ liệu minh họa. Chế độ xem trước chỉ hỗ trợ xem giao diện và điều hướng.</p>
  </div>;
}
