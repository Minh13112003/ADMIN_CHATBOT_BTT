import { useState, type ReactNode } from 'react';
import { COMPANY, OFFICES_OVERSEAS, OFFICES_VN, type Office } from './noi-dung-app/companyInfo';
import { PRIVACY_SECTIONS, PRIVACY_SOURCE } from './noi-dung-app/privacyContent';
import {
  TERMS_ACCOUNT, TERMS_AI_NOTICE, TERMS_CONTACT, TERMS_RESPONSIBILITY, TERMS_SCOPE, TERMS_UPDATED_AT, TERMS_VOUCHER, TOUR_TERMS, type TourKind,
} from './noi-dung-app/termsContent';

/**
 * Hai màn "Điều khoản & chính sách" và "Về BenThanh Tourist" của khung iPhone xem trước (2026-12-24),
 * vẽ lại theo app/(root)/(profile)/terms.tsx và about.tsx của app Mobile. Nội dung chép ở ./noi-dung-app.
 * Gọi điện, gửi email, mở website bị tắt trong bản xem trước (gọi block).
 */

type Props = { dark: boolean; back: () => void; block: (m: string) => void };

const PERCENT_RE = /(\d+%\s(?:tiền cọc tour|tiền tour|giá tour(?: du lịch)?|trên giá tour du lịch))/g;

function mau(dark: boolean) {
  return {
    nen: dark ? 'bg-[#111318] text-slate-100' : 'bg-[#F5F6FA] text-slate-800',
    the: dark ? 'bg-[#1A1F2B] border-[#272D3C]' : 'bg-white border-slate-100',
    chinh: dark ? 'text-slate-100' : 'text-slate-800',
    than: dark ? 'text-slate-300' : 'text-slate-600',
    mo: dark ? 'text-slate-400' : 'text-slate-500',
    vach: dark ? 'border-slate-700/60' : 'border-slate-100',
  };
}

function NutQuayLai({ back, trang }: { back: () => void; trang?: boolean }) {
  return (
    <button type="button" aria-label="Quay lại" onClick={back} className={`grid size-10 shrink-0 place-items-center rounded-full ${trang ? 'bg-white/15 text-white' : 'bg-black/5 text-current'}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
    </button>
  );
}

function MucDieuKhoan({ so, title, dark, defaultOpen = false, children }: { so: number; title: string; dark: boolean; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const m = mau(dark);
  return (
    <div className={`mb-2.5 overflow-hidden rounded-2xl border ${m.the}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[52px] w-full items-center px-3.5 py-3.5 text-left">
        <span className="mr-2.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[#D0021B]/15 text-[12px] font-black text-[#D0021B]">{so}</span>
        <span className={`flex-1 pr-2 text-[14px] font-bold ${m.chinh}`}>{title}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`shrink-0 transition-transform ${m.mo} ${open ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && <div className={`border-t px-3.5 pb-3.5 pt-3 ${m.vach}`}>{children}</div>}
    </div>
  );
}

export function ManDieuKhoan({ dark, back }: Props) {
  const [tab, setTab] = useState<'terms' | 'privacy'>('terms');
  const [kind, setKind] = useState<TourKind>('domestic');
  const m = mau(dark);
  const Bullets = ({ items }: { items: readonly string[] }) => (
    <div>{items.map((t, i) => <p key={i} className={`mb-2 text-[12px] leading-6 ${m.than}`}><b className="font-black text-[#D0021B]">•&nbsp; </b>{t}</p>)}</div>
  );
  const Sub = ({ children }: { children: string }) => <p className={`mb-2 text-[12px] font-bold uppercase tracking-wider ${m.mo}`}>{children}</p>;
  const Ai = ({ label = 'Thông tin do AI soạn' }: { label?: string }) => (
    <span className={`mb-2 inline-block rounded-full border px-2.5 py-1 text-[12px] font-bold ${dark ? 'border-indigo-400/30 bg-indigo-500/15 text-indigo-300' : 'border-indigo-100 bg-indigo-50 text-indigo-700'}`}>{label}</span>
  );
  const Phi = ({ text }: { text: string }) => (
    <p className={`border-b px-3.5 py-3 text-[12px] leading-6 last:border-b-0 ${m.vach} ${m.than}`}>
      {text.split(PERCENT_RE).map((x, i) => (i % 2 === 1 ? <b key={i} className="font-bold text-[#D0021B]">{x}</b> : x))}
    </p>
  );
  const Seg = <K extends string>({ items, value, onChange, nen }: { items: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void; nen: string }) => (
    <div className={`flex rounded-2xl p-1 ${nen}`}>
      {items.map(([k, label]) => (
        <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k}
          className={`h-11 flex-1 rounded-xl text-[12px] font-bold ${value === k ? (dark ? 'bg-slate-600 text-white' : 'bg-white text-[#B30118]') : m.mo}`}>{label}</button>
      ))}
    </div>
  );
  const d = TOUR_TERMS[kind];
  return (
    <div className={`min-h-full ${m.nen}`}>
      <div className="flex items-center px-4 pb-2 pt-[58px]">
        <NutQuayLai back={back} />
        <strong className={`ml-4 text-[20px] font-black ${m.chinh}`}>Điều khoản & chính sách</strong>
      </div>
      <div className="mx-4 mt-2">
        <Seg items={[['terms', 'Điều khoản sử dụng'], ['privacy', 'Chính sách bảo mật']] as const} value={tab} onChange={setTab} nen={dark ? 'bg-slate-800' : 'bg-slate-200/70'} />
      </div>
      <div key={tab} className="px-4 pb-10 pt-4">
        {tab === 'terms' ? (
          <>
            <div className={`mb-3 rounded-2xl border p-3.5 ${dark ? 'border-indigo-400/20 bg-indigo-500/10' : 'border-indigo-100 bg-indigo-50'}`}>
              <Ai />
              <p className={`text-[12px] leading-5 ${dark ? 'text-indigo-200' : 'text-indigo-900'}`}>{TERMS_AI_NOTICE}</p>
            </div>
            <p className={`mb-3 pl-1 text-[12px] ${m.mo}`}>Cập nhật lần cuối: {TERMS_UPDATED_AT}</p>
            <MucDieuKhoan so={1} title="Phạm vi áp dụng" dark={dark} defaultOpen>
              <Ai />
              <p className={`mb-3 text-[12px] leading-6 ${m.than}`}>{TERMS_SCOPE.intro}</p>
              <Bullets items={TERMS_SCOPE.bullets} />
            </MucDieuKhoan>
            <MucDieuKhoan so={2} title="Tài khoản người dùng" dark={dark}><Ai /><Bullets items={TERMS_ACCOUNT} /></MucDieuKhoan>
            <MucDieuKhoan so={3} title="Điều kiện đặt tour, thanh toán và huỷ tour" dark={dark}>
              <p className={`mb-3 text-[12px] leading-6 ${m.than}`}>Điều kiện khác nhau giữa tour trong nước và tour nước ngoài. Mỗi loại áp dụng chung cho mọi tour thuộc loại đó.</p>
              <div className="mb-3"><Seg items={[['domestic', 'Tour trong nước'], ['foreign', 'Tour nước ngoài']] as const} value={kind} onChange={setKind} nen={dark ? 'bg-slate-900' : 'bg-slate-100'} /></div>
              <div className="mb-4">
                <Sub>Thanh toán</Sub>
                {d.pay.map((t, i) => <p key={i} className={`mb-2 text-[12px] leading-6 ${m.than}`}><b className={`font-black ${m.chinh}`}>{i + 1}.&nbsp; </b>{t}</p>)}
              </div>
              <div className="mb-4"><Sub>Thủ tục chuyển / huỷ tour</Sub><Bullets items={d.procedure} /></div>
              <div className="mb-4">
                <Sub>Phí chuyển / huỷ tour</Sub>
                <div className={`overflow-hidden rounded-2xl border ${dark ? 'border-slate-700/60 bg-slate-900/40' : 'border-slate-100 bg-white'}`}>{d.fees.map((t, i) => <Phi key={i} text={t} />)}</div>
                <p className={`mt-2 text-[12px] leading-5 ${m.mo}`}>{d.feeNote}</p>
              </div>
              <Sub>Lưu ý khi đăng ký tour</Sub>
              {d.groups.map((g) => <div key={g.title} className="mb-3"><p className={`mb-2 text-[13px] font-bold ${m.chinh}`}>{g.title}</p><Bullets items={g.items} /></div>)}
            </MucDieuKhoan>
            <MucDieuKhoan so={4} title="Voucher và khuyến mãi" dark={dark}>
              <Ai />
              <p className={`mb-1.5 text-[13px] font-bold ${m.chinh}`}>4.1 Voucher phát hành trong năm</p>
              <Bullets items={[TERMS_VOUCHER.yearly]} />
              <p className={`mb-1.5 mt-2 text-[13px] font-bold ${m.chinh}`}>4.2 Voucher theo hạng thành viên</p>
              <Ai label="Dự kiến, công ty chưa chốt" />
              <Bullets items={[TERMS_VOUCHER.tierIntro]} />
              <div className={`mb-3 overflow-hidden rounded-2xl border ${dark ? 'border-slate-700/60 bg-slate-900/40' : 'border-slate-100 bg-white'}`}>
                {TERMS_VOUCHER.tiers.map((t, i) => (
                  <div key={t.tier} className={`flex items-center px-3.5 py-3 ${i > 0 ? `border-t ${m.vach}` : ''}`}>
                    <div className="flex-1"><p className={`text-[12px] font-bold ${m.chinh}`}>{t.tier}</p><p className="select-text text-[12px] font-bold text-[#B30118]">{t.code}</p></div>
                    <div className="text-right"><p className={`text-[12px] font-bold ${m.chinh}`}>Giảm {t.percent}</p><p className={`text-[12px] ${m.mo}`}>tối đa {t.perMonth}/tháng</p></div>
                  </div>
                ))}
              </div>
              <p className={`mb-1.5 mt-2 text-[13px] font-bold ${m.chinh}`}>4.3 Voucher đặt mua (cá nhân, công ty, doanh nghiệp)</p>
              <Bullets items={TERMS_VOUCHER.purchased} />
              <div className={`mt-1 rounded-2xl border p-3.5 ${dark ? 'border-emerald-400/20 bg-emerald-500/10' : 'border-emerald-100 bg-emerald-50'}`}>
                <p className={`mb-1 text-[12px] font-bold ${dark ? 'text-emerald-300' : 'text-emerald-800'}`}>Ví dụ</p>
                {TERMS_VOUCHER.example.map((t, i) => <p key={i} className={`mb-1 text-[12px] leading-5 ${dark ? 'text-emerald-100' : 'text-emerald-900'}`}>•&nbsp; {t}</p>)}
              </div>
            </MucDieuKhoan>
            <MucDieuKhoan so={5} title="Trách nhiệm của các bên" dark={dark}><Ai /><Bullets items={TERMS_RESPONSIBILITY} /></MucDieuKhoan>
            <MucDieuKhoan so={6} title="Liên hệ" dark={dark}><Bullets items={TERMS_CONTACT} /></MucDieuKhoan>
          </>
        ) : (
          <>
            <p className={`mb-3 pl-1 text-[12px] leading-5 ${m.mo}`}>{PRIVACY_SOURCE}</p>
            {PRIVACY_SECTIONS.map((s, i) => <MucDieuKhoan key={s.title} so={i + 1} title={s.title} dark={dark} defaultOpen={i === 0}><Bullets items={s.items} /></MucDieuKhoan>)}
            <MucDieuKhoan so={PRIVACY_SECTIONS.length + 1} title="Liên hệ" dark={dark}><Bullets items={TERMS_CONTACT} /></MucDieuKhoan>
          </>
        )}
      </div>
    </div>
  );
}

export function ManGioiThieu({ dark, back, block }: Props) {
  const m = mau(dark);
  const nhom = `overflow-hidden rounded-[20px] border ${m.the}`;
  const Nhan = ({ children }: { children: string }) => <p className={`mb-2 pl-1 text-[12px] font-bold uppercase tracking-wider ${m.mo}`}>{children}</p>;
  const Dong = ({ label, value, last }: { label: string; value: string; last?: boolean }) => (
    <div className={`px-4 py-3 ${last ? '' : `border-b ${m.vach}`}`}><p className={`text-[12px] ${m.mo}`}>{label}</p><p className={`mt-0.5 text-[12px] font-semibold ${m.chinh}`}>{value}</p></div>
  );
  const Lien = ({ label, value, viec, last }: { label: string; value: string; viec: string; last?: boolean }) => (
    <button type="button" onClick={() => block(`${viec} bị tắt trong bản xem trước`)} className={`flex w-full items-center px-4 text-left ${last ? '' : `border-b ${m.vach}`}`}>
      <span className={`mr-3.5 grid size-9 place-items-center rounded-xl ${dark ? 'bg-[#D0021B]/20' : 'bg-[#D0021B]/10'} text-[#D0021B]`} aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </span>
      <span className="flex-1 py-2"><span className={`block text-[12px] ${m.mo}`}>{label}</span><span className={`block text-[12px] font-bold ${m.chinh}`}>{value}</span></span>
    </button>
  );
  const VanPhong = ({ o, last }: { o: Office; last: boolean }) => (
    <div className={`px-4 py-3 ${last ? '' : `border-b ${m.vach}`}`}>
      <p className={`text-[12px] font-bold ${m.chinh}`}>{o.name}</p>
      <p className={`mt-0.5 text-[12px] leading-5 ${m.than}`}>{o.address}</p>
      {o.phones.map((p) => <button key={p.label + p.number} type="button" onClick={() => block('Gọi điện bị tắt trong bản xem trước')} className="mt-0.5 block text-left text-[12px] font-semibold text-[#B30118]"><span className={`font-medium ${m.mo}`}>{p.label} </span>{p.number}</button>)}
    </div>
  );
  return (
    <div className={`min-h-full pb-10 ${m.nen}`}>
      <div className={`rounded-b-[28px] bg-gradient-to-b px-4 pb-7 pt-[58px] ${dark ? 'from-[#2A2E38] via-[#1E222B] to-[#14161C]' : 'from-[#B30014] via-[#8A0010] to-[#5C000B]'}`}>
        <div className="mb-4 flex items-center"><NutQuayLai back={back} trang /><strong className="ml-3 text-[17px] font-bold text-white">Về BenThanh Tourist</strong></div>
        <div className="flex justify-center"><img src="/mobile-preview/Logo_BTT-trimmed.png" alt="BenThanh Tourist" className="h-[90px] w-[250px] object-contain" /></div>
        <div className="mt-3 flex rounded-2xl border border-white/15 bg-white/10 py-3">
          {COMPANY.stats.map((s, i) => <div key={s.label} className={`flex-1 text-center ${i > 0 ? 'border-l border-white/20' : ''}`}><p className="text-[20px] font-black text-white">{s.value}</p><p className="text-[12px] text-white/80">{s.label}</p></div>)}
        </div>
      </div>
      <div className="flex flex-col gap-6 px-4 pt-6">
        <div>
          <Nhan>Giới thiệu</Nhan>
          <div className={`rounded-[20px] border p-4 ${m.the}`}>
            {COMPANY.intro.map((t, i) => <p key={i} className={`text-[12px] leading-6 ${i > 0 ? 'mt-3' : ''} ${m.than}`}>{t}</p>)}
            <p className={`mb-2 mt-4 text-[12px] font-bold ${m.chinh}`}>Lĩnh vực hoạt động</p>
            <div className="flex flex-wrap gap-2">{COMPANY.businessLines.map((b) => <span key={b} className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${dark ? 'bg-[#D0021B]/20 text-red-200' : 'bg-[#D0021B]/10 text-[#B30118]'}`}>{b}</span>)}</div>
          </div>
        </div>
        <div>
          <Nhan>Thông tin doanh nghiệp</Nhan>
          <div className={nhom}>
            <Dong label="Tên doanh nghiệp" value={COMPANY.name} />
            <Dong label="Tên thương hiệu" value={COMPANY.brand} />
            <Dong label="Tổng Giám đốc" value={COMPANY.ceo} />
            <Dong label="Mã số thuế" value={COMPANY.taxCode} />
            <Dong label="Giấy phép kinh doanh" value={COMPANY.license} />
            <Dong label="Giấy phép kinh doanh lữ hành quốc tế" value={COMPANY.travelLicense} />
            <Dong label="Trụ sở chính" value={COMPANY.hq} last />
          </div>
        </div>
        <div>
          <Nhan>Liên hệ</Nhan>
          <div className={nhom}>
            <Lien label="Tổng đài" value={COMPANY.hotline} viec="Gọi điện" />
            <Lien label="Điện thoại" value={COMPANY.tel} viec="Gọi điện" />
            <Lien label="Email" value={COMPANY.email} viec="Gửi email" />
            <Lien label="Website" value={COMPANY.website} viec="Mở website" last />
          </div>
        </div>
        <div>
          <Nhan>Đường dây theo dịch vụ</Nhan>
          <div className={nhom}>
            {COMPANY.serviceLines.map((l, i) => (
              <button key={l.label} type="button" onClick={() => block('Gọi điện bị tắt trong bản xem trước')} className={`flex min-h-12 w-full items-center px-4 text-left ${i === COMPANY.serviceLines.length - 1 ? '' : `border-b ${m.vach}`}`}>
                <span className={`flex-1 text-[12px] font-semibold ${m.chinh}`}>{l.label}</span><span className="text-[12px] font-bold text-[#B30118]">{l.number}</span>
              </button>
            ))}
          </div>
        </div>
        <div><Nhan>Văn phòng & chi nhánh</Nhan><div className={nhom}>{OFFICES_VN.map((o, i) => <VanPhong key={o.name} o={o} last={i === OFFICES_VN.length - 1} />)}</div></div>
        <div><Nhan>Đại lý du lịch ở nước ngoài</Nhan><div className={nhom}>{OFFICES_OVERSEAS.map((o, i) => <VanPhong key={o.name} o={o} last={i === OFFICES_OVERSEAS.length - 1} />)}</div></div>
        <div>
          <Nhan>Thành viên các hiệp hội</Nhan>
          <div className={nhom}>
            {COMPANY.associations.map((a, i) => (
              <div key={a.code} className={`flex items-center gap-3 px-4 py-3 ${i === COMPANY.associations.length - 1 ? '' : `border-b ${m.vach}`}`}>
                <span className={`grid h-9 min-w-12 place-items-center rounded-xl px-2 text-[12px] font-black ${dark ? 'bg-slate-800 text-slate-100' : 'bg-slate-100 text-slate-800'}`}>{a.code}</span>
                <span className={`text-[12px] ${m.than}`}>{a.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
