import { useId, useState, type ReactNode } from 'react';
import { DatePicker } from '@/components/DatePicker';
import { DeleteButton, IconPlus, inputClass, Segmented, Switch } from '@/components/ui';
import { IconBtn } from './TourAdder';
import type { Company, FaqCategory, MobileContent, Office, Terms, TourKind, TourTerms } from './noi-dung';

/** Các ô nhập của trang Quản trị Mobile. Mỗi phần nhận giá trị và hàm đổi, không tự giữ dữ liệu. */

const LEN = <path d="m18 15-6-6-6 6" />;
const XUONG = <path d="m6 9 6 6 6-6" />;
const XOA = <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />;
const doiCho = <T,>(ds: T[], i: number, buoc: number) => { const r = [...ds]; [r[i], r[i + buoc]] = [r[i + buoc], r[i]]; return r; };

function The({ title, hint, children, action }: { title: string; hint?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{title}</h3>{action}</div>
      {hint && <p className="-mt-1.5 text-sm text-muted">{hint}</p>}
      {children}
    </section>
  );
}

function O({ label, value, onChange, hint, type = 'text', dai }: { label: string; value: string; onChange: (v: string) => void; hint?: string; type?: 'text' | 'tel' | 'email'; dai?: boolean }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm">
      <label htmlFor={id} className="font-medium">{label}</label>
      {dai ? <Vung id={id} value={value} onChange={onChange} /> : <input id={id} type={type} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} />}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

/** Ô nhiều dòng tự cao theo chữ: lớp chữ ẩn phía sau giữ chiều cao, không cần đo bằng JavaScript. */
function Vung({ value, onChange, id, label }: { value: string; onChange: (v: string) => void; id?: string; label?: string }) {
  return (
    <span className="grid min-w-0 flex-1">
      <span aria-hidden="true" className={`${inputClass} invisible col-start-1 row-start-1 whitespace-pre-wrap py-2.5 leading-6 [overflow-wrap:anywhere] max-sm:text-[16px]`}>{value + ' '}</span>
      <textarea id={id} aria-label={label} rows={1} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} col-start-1 row-start-1 resize-none overflow-hidden py-2.5 leading-6 [overflow-wrap:anywhere]`} />
    </span>
  );
}

function BatTat({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <div className="flex items-center justify-between gap-3"><div className="text-sm"><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</div><Switch checked={checked} label={label} onChange={onChange} /></div>;
}

/** Danh sách câu chữ: mỗi dòng một ô, đổi thứ tự, xoá, thêm. */
function Dong({ label, items, onChange, them = 'Thêm dòng', max = 40, trong }: { label: string; items: string[]; onChange: (v: string[]) => void; them?: string; max?: number; trong?: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2 text-sm">
      <span className="font-medium">{label}</span>
      {!items.length && <p className="text-muted">{trong ?? 'Chưa có dòng nào.'}</p>}
      {items.map((t, i) => (
        <div key={i} className="flex items-start gap-1 max-sm:flex-wrap max-sm:justify-end">
          <Vung label={`${label}, dòng ${i + 1}`} value={t} onChange={(v) => onChange(items.map((x, k) => (k === i ? v : x)))} />
          <span className="flex shrink-0 max-sm:w-full max-sm:justify-end">
            <IconBtn label={`Đưa dòng ${i + 1} lên`} disabled={i === 0} onClick={() => onChange(doiCho(items, i, -1))}>{LEN}</IconBtn>
            <IconBtn label={`Đưa dòng ${i + 1} xuống`} disabled={i === items.length - 1} onClick={() => onChange(doiCho(items, i, 1))}>{XUONG}</IconBtn>
            <IconBtn label={`Xoá dòng ${i + 1}`} onClick={() => onChange(items.filter((_, k) => k !== i))}>{XOA}</IconBtn>
          </span>
        </div>
      ))}
      <button type="button" className="btn btn-secondary btn-sm self-start" disabled={items.length >= max} onClick={() => onChange([...items, ''])}><IconPlus />{them}</button>
    </div>
  );
}

/** Danh sách mục có nhiều ô: gập lại thành từng thẻ, bấm tên để mở. */
function Muc<T>({ items, onChange, ten, phu, moi, them, max, children }: {
  items: T[]; onChange: (v: T[]) => void; ten: (x: T) => string; phu?: (x: T) => string; moi: () => T; them: string; max: number; children: (x: T, doi: (v: Partial<T>) => void) => ReactNode;
}) {
  const [mo, setMo] = useState<number | null>(null);
  const move = (i: number, b: number) => { onChange(doiCho(items, i, b)); setMo((m) => (m === i ? i + b : m === i + b ? i : m)); };
  return (
    <div className="flex flex-col gap-2">
      {!items.length && <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-sm text-muted">Chưa có mục nào, phần này sẽ ẩn trong app.</p>}
      {items.map((x, i) => (
        <div key={i} className="rounded-lg border border-line">
          <div className="flex items-center gap-1 pr-1">
            <button type="button" aria-expanded={mo === i} onClick={() => setMo(mo === i ? null : i)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`shrink-0 text-muted transition-transform ${mo === i ? 'rotate-90' : ''}`}><path d="m9 6 6 6-6 6" /></svg>
              <span className="min-w-0"><span className="line-clamp-2 text-sm font-semibold">{ten(x).trim() || 'Chưa có tên'}</span>{phu && <span className="block truncate text-xs text-muted">{phu(x)}</span>}</span>
            </button>
            <IconBtn label="Đưa lên" disabled={i === 0} onClick={() => move(i, -1)}>{LEN}</IconBtn>
            <IconBtn label="Đưa xuống" disabled={i === items.length - 1} onClick={() => move(i, 1)}>{XUONG}</IconBtn>
          </div>
          {mo === i && (
            <div className="flex flex-col gap-3 border-t border-line p-3">
              {children(x, (v) => onChange(items.map((y, k) => (k === i ? { ...y, ...v } : y))))}
              <div className="flex justify-end"><DeleteButton label={`Xoá ${ten(x) || 'mục này'}`} onConfirm={() => { onChange(items.filter((_, k) => k !== i)); setMo(null); }} /></div>
            </div>
          )}
        </div>
      ))}
      <button type="button" className="btn btn-secondary btn-sm self-start" disabled={items.length >= max} onClick={() => { onChange([...items, moi()]); setMo(items.length); }}><IconPlus />{them}</button>
    </div>
  );
}

const HAI_COT = 'grid gap-3 sm:grid-cols-2';

export function SuaDoanhNghiep({ v, doi }: { v: Company; doi: (v: Partial<Company>) => void }) {
  return (
    <>
      <The title="Thông tin doanh nghiệp">
        <O label="Tên doanh nghiệp" value={v.name} onChange={(name) => doi({ name })} />
        <div className={HAI_COT}>
          <O label="Tên thương hiệu" value={v.brand} onChange={(brand) => doi({ brand })} />
          <O label="Tổng Giám đốc" value={v.ceo} onChange={(ceo) => doi({ ceo })} />
          <O label="Mã số thuế" value={v.taxCode} onChange={(taxCode) => doi({ taxCode })} />
          <O label="Giấy phép lữ hành quốc tế" value={v.travelLicense} onChange={(travelLicense) => doi({ travelLicense })} />
        </div>
        <O dai label="Giấy phép kinh doanh" value={v.license} onChange={(license) => doi({ license })} />
        <O dai label="Trụ sở chính" value={v.hq} onChange={(hq) => doi({ hq })} />
        <p className="text-xs text-muted">Đổi tên công ty, mã số thuế hoặc giấy phép thì xem lại cả Điều 1 ở tab Điều khoản, vì câu mở đầu có nhắc các thông tin này.</p>
      </The>
      <The title="Liên hệ" hint="Dùng chung cho màn Về BenThanh Tourist, mục Liên hệ của Điều khoản và Bảo mật, và nút gọi tổng đài ở tab Tài khoản.">
        <div className={HAI_COT}>
          <O type="tel" label="Tổng đài" value={v.hotline} onChange={(hotline) => doi({ hotline })} />
          <O type="tel" label="Điện thoại" value={v.tel} onChange={(tel) => doi({ tel })} />
          <O type="email" label="Email" value={v.email} onChange={(email) => doi({ email })} />
          <O label="Website" value={v.website} onChange={(website) => doi({ website })} />
        </div>
      </The>
      <The title="Giới thiệu">
        <Dong label="Các đoạn giới thiệu" items={v.intro} max={10} them="Thêm đoạn" onChange={(intro) => doi({ intro })} />
        <Dong label="Lĩnh vực hoạt động" items={v.businessLines} max={20} them="Thêm lĩnh vực" onChange={(businessLines) => doi({ businessLines })} />
      </The>
      <The title="Số nổi bật" hint="Tối đa 3 ô trên đầu màn giới thiệu, ví dụ: 35+ năm phát triển.">
        <Muc items={v.stats} max={3} them="Thêm số" ten={(x) => `${x.value} ${x.label}`} moi={() => ({ value: '', label: '' })} onChange={(stats) => doi({ stats })}>
          {(x, d) => <div className={HAI_COT}><O label="Số" value={x.value} onChange={(value) => d({ value })} /><O label="Chú thích" value={x.label} onChange={(label) => d({ label })} /></div>}
        </Muc>
      </The>
      <The title="Đường dây theo dịch vụ">
        <Muc items={v.serviceLines} max={15} them="Thêm đường dây" ten={(x) => x.label} phu={(x) => x.number} moi={() => ({ label: '', number: '' })} onChange={(serviceLines) => doi({ serviceLines })}>
          {(x, d) => <div className={HAI_COT}><O label="Dịch vụ" value={x.label} onChange={(label) => d({ label })} /><O type="tel" label="Số điện thoại" value={x.number} onChange={(number) => d({ number })} /></div>}
        </Muc>
      </The>
      <The title="Thành viên các hiệp hội">
        <Muc items={v.associations} max={15} them="Thêm hiệp hội" ten={(x) => x.code} phu={(x) => x.name} moi={() => ({ code: '', name: '' })} onChange={(associations) => doi({ associations })}>
          {(x, d) => <div className={HAI_COT}><O label="Tên viết tắt" value={x.code} onChange={(code) => d({ code })} /><O label="Tên đầy đủ" value={x.name} onChange={(name) => d({ name })} /></div>}
        </Muc>
      </The>
    </>
  );
}

function DsVanPhong({ title, them, items, onChange }: { title: string; them: string; items: Office[]; onChange: (v: Office[]) => void }) {
  return (
    <The title={title}>
      <Muc items={items} max={40} them={them} ten={(x) => x.name} phu={(x) => x.address} moi={(): Office => ({ name: '', address: '', phones: [{ label: 'ĐT', number: '' }] })} onChange={onChange}>
        {(x, d) => (
          <>
            <O label="Tên" value={x.name} onChange={(name) => d({ name })} />
            <O dai label="Địa chỉ" hint="App dùng địa chỉ này để mở bản đồ chỉ đường." value={x.address} onChange={(address) => d({ address })} />
            <span className="text-sm font-medium">Số điện thoại</span>
            {x.phones.map((p, i) => {
              const sua = (v: Partial<typeof p>) => d({ phones: x.phones.map((y, k) => (k === i ? { ...y, ...v } : y)) });
              return (
                <div key={i} className="flex items-center gap-2">
                  <input aria-label={`Loại số ${i + 1}`} placeholder="ĐT, Hotline..." className={`${inputClass} !w-28 shrink-0`} value={p.label} onChange={(e) => sua({ label: e.target.value })} />
                  <input aria-label={`Số điện thoại ${i + 1}`} type="tel" className={`${inputClass} min-w-0`} value={p.number} onChange={(e) => sua({ number: e.target.value })} />
                  <IconBtn label={`Xoá số ${i + 1}`} onClick={() => d({ phones: x.phones.filter((_, k) => k !== i) })}>{XOA}</IconBtn>
                </div>
              );
            })}
            <button type="button" className="btn btn-secondary btn-sm self-start" disabled={x.phones.length >= 6} onClick={() => d({ phones: [...x.phones, { label: 'Hotline', number: '' }] })}><IconPlus />Thêm số</button>
          </>
        )}
      </Muc>
    </The>
  );
}

export function SuaVanPhong({ v, doi }: { v: MobileContent; doi: (v: Partial<MobileContent>) => void }) {
  return (
    <>
      <DsVanPhong title="Văn phòng & chi nhánh" them="Thêm văn phòng" items={v.officesVn} onChange={(officesVn) => doi({ officesVn })} />
      <DsVanPhong title="Đại lý du lịch ở nước ngoài" them="Thêm đại lý" items={v.officesOverseas} onChange={(officesOverseas) => doi({ officesOverseas })} />
    </>
  );
}

export function SuaDieuKhoan({ v, doi }: { v: Terms; doi: (v: Partial<Terms>) => void }) {
  const [loai, setLoai] = useState<TourKind>('domestic');
  const ngayId = useId();
  const t = v.tour[loai];
  const doiTour = (x: Partial<TourTerms>) => doi({ tour: { ...v.tour, [loai]: { ...t, ...x } } });
  const doiVc = (x: Partial<Terms['voucher']>) => doi({ voucher: { ...v.voucher, ...x } });
  return (
    <>
      <The title="Chung">
        <div className="flex flex-col gap-1.5 text-sm">
          <label htmlFor={ngayId} className="font-medium">Ngày cập nhật</label>
          <DatePicker inputId={ngayId} label="Ngày cập nhật" value={v.updatedAt} onChange={(updatedAt) => doi({ updatedAt })} />
          <span className="text-xs text-muted">Để trống thì khi xuất bản tự lấy ngày hôm đó.</span>
        </div>
        <BatTat label='Hiện nhãn "Thông tin do AI soạn"' hint="Công ty duyệt nội dung xong thì tắt." checked={v.showAi} onChange={(showAi) => doi({ showAi })} />
        {v.showAi && <O dai label="Ghi chú ở đầu trang" value={v.aiNotice} onChange={(aiNotice) => doi({ aiNotice })} />}
      </The>
      <The title="Điều 1. Phạm vi áp dụng">
        <O dai label="Lời mở đầu" value={v.scope.intro} onChange={(intro) => doi({ scope: { ...v.scope, intro } })} />
        <Dong label="Các dòng" items={v.scope.bullets} onChange={(bullets) => doi({ scope: { ...v.scope, bullets } })} />
      </The>
      <The title="Điều 2. Tài khoản người dùng"><Dong label="Các dòng" items={v.account} onChange={(account) => doi({ account })} /></The>
      <The title="Điều 3. Đặt tour, thanh toán và huỷ tour" action={<Segmented label="Loại tour" items={[{ key: 'domestic', label: 'Trong nước' }, { key: 'foreign', label: 'Nước ngoài' }]} value={loai} onChange={setLoai} />}>
        <div key={loai} className="flex flex-col gap-4">
          <Dong label="Thanh toán" items={t.pay} onChange={(pay) => doiTour({ pay })} />
          <Dong label="Thủ tục chuyển / huỷ tour" items={t.procedure} onChange={(procedure) => doiTour({ procedure })} />
          <Dong label="Phí chuyển / huỷ tour" items={t.fees} them="Thêm mức phí" onChange={(fees) => doiTour({ fees })} />
          <O dai label="Ghi chú dưới bảng phí" value={t.feeNote} onChange={(feeNote) => doiTour({ feeNote })} />
          <span className="text-sm font-medium">Lưu ý khi đăng ký tour</span>
          <Muc items={t.groups} max={15} them="Thêm nhóm lưu ý" ten={(x) => x.title} phu={(x) => `${x.items.length} dòng`} moi={() => ({ title: '', items: [''] })} onChange={(groups) => doiTour({ groups })}>
            {(x, d) => <><O label="Tiêu đề" value={x.title} onChange={(title) => d({ title })} /><Dong label="Các dòng" items={x.items} onChange={(items) => d({ items })} /></>}
          </Muc>
        </div>
      </The>
      <The title="Điều 4. Voucher và khuyến mãi" hint="Chỉ là chữ khách đọc trong app. Voucher thật tạo ở trang Voucher.">
        <O dai label="4.1 Voucher phát hành trong năm" value={v.voucher.yearly} onChange={(yearly) => doiVc({ yearly })} />
        <O dai label="4.2 Voucher theo hạng thành viên" value={v.voucher.tierIntro} onChange={(tierIntro) => doiVc({ tierIntro })} />
        <BatTat label='Hiện nhãn "Dự kiến, công ty chưa chốt"' checked={v.voucher.tierPending} onChange={(tierPending) => doiVc({ tierPending })} />
        <Muc items={v.voucher.tiers} max={10} them="Thêm hạng" ten={(x) => x.tier} phu={(x) => `${x.code} · giảm ${x.percent}`} moi={() => ({ tier: '', code: '', percent: '', perMonth: '' })} onChange={(tiers) => doiVc({ tiers })}>
          {(x, d) => <div className={HAI_COT}><O label="Hạng" value={x.tier} onChange={(tier) => d({ tier })} /><O label="Mã voucher" value={x.code} onChange={(code) => d({ code })} /><O label="Mức giảm" value={x.percent} onChange={(percent) => d({ percent })} hint="Ví dụ 5%" /><O label="Số lần mỗi tháng" value={x.perMonth} onChange={(perMonth) => d({ perMonth })} hint="Ví dụ 3 lần" /></div>}
        </Muc>
        <Dong label="4.3 Voucher đặt mua" items={v.voucher.purchased} onChange={(purchased) => doiVc({ purchased })} />
        <Dong label="Ví dụ" items={v.voucher.example} max={20} onChange={(example) => doiVc({ example })} trong="Không có ví dụ, khung này ẩn trong app." />
      </The>
      <The title="Điều 5. Trách nhiệm của các bên"><Dong label="Các dòng" items={v.responsibility} onChange={(responsibility) => doi({ responsibility })} /></The>
      <p className="text-sm text-muted">Điều 6. Liên hệ tự lấy từ tab Doanh nghiệp.</p>
    </>
  );
}

export function SuaBaoMat({ v, doi }: { v: MobileContent['privacy']; doi: (v: Partial<MobileContent['privacy']>) => void }) {
  return (
    <The title="Chính sách bảo mật" hint="Mục Liên hệ ở cuối tự lấy từ tab Doanh nghiệp.">
      <O dai label="Dòng ghi nguồn ở đầu trang" value={v.source} onChange={(source) => doi({ source })} />
      <Muc items={v.sections} max={30} them="Thêm mục" ten={(x) => x.title} phu={(x) => `${x.items.length} dòng`} moi={() => ({ title: '', items: [''] })} onChange={(sections) => doi({ sections })}>
        {(x, d) => <><O dai label="Tiêu đề" value={x.title} onChange={(title) => d({ title })} /><Dong label="Các dòng" items={x.items} onChange={(items) => d({ items })} /></>}
      </Muc>
    </The>
  );
}

export function SuaHoiDap({ v, doi }: { v: MobileContent['faq']; doi: (v: Partial<MobileContent['faq']>) => void }) {
  const doiNhom = (i: number, x: Partial<FaqCategory>) => doi({ categories: v.categories.map((c, k) => (k === i ? { ...c, ...x } : c)) });
  return (
    <>
      <The title="Chung">
        <BatTat label="Hiện ghi chú AI soạn" hint="Công ty duyệt nội dung xong thì tắt." checked={v.showAi} onChange={(showAi) => doi({ showAi })} />
        {v.showAi && <O dai label="Ghi chú" value={v.notice} onChange={(notice) => doi({ notice })} />}
      </The>
      {v.categories.map((c, i) => (
        <The key={c.id} title={c.title || 'Nhóm chưa có tên'} action={<div className="flex items-center"><IconBtn label="Đưa nhóm lên" disabled={i === 0} onClick={() => doi({ categories: doiCho(v.categories, i, -1) })}>{LEN}</IconBtn><IconBtn label="Đưa nhóm xuống" disabled={i === v.categories.length - 1} onClick={() => doi({ categories: doiCho(v.categories, i, 1) })}>{XUONG}</IconBtn><DeleteButton label={`Xoá nhóm ${c.title}`} onConfirm={() => doi({ categories: v.categories.filter((_, k) => k !== i) })} /></div>}>
          <O label="Tên nhóm" value={c.title} onChange={(title) => doiNhom(i, { title })} />
          <Muc items={c.items} max={40} them="Thêm câu hỏi" ten={(x) => x.q} moi={() => ({ q: '', a: [''] })} onChange={(items) => doiNhom(i, { items })}>
            {(x, d) => <><O dai label="Câu hỏi" value={x.q} onChange={(q) => d({ q })} /><Dong label="Trả lời" items={x.a} max={15} them="Thêm đoạn" onChange={(a) => d({ a })} /></>}
          </Muc>
        </The>
      ))}
      <button type="button" className="btn btn-secondary self-start" disabled={v.categories.length >= 15} onClick={() => doi({ categories: [...v.categories, { id: 'nhom-' + Date.now().toString(36), title: '', items: [{ q: '', a: [''] }] }] })}><IconPlus />Thêm nhóm câu hỏi</button>
    </>
  );
}
