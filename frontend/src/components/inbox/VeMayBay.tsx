import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import useSWR, { mutate as globalMutate } from 'swr';
import { ApiError, del, fetcher, loiCua, patch, post, postForm } from '@/lib/api';
import type { Conversation, FlightTicket, FlightTicketDeal, FlightTicketList } from '@/lib/types';
import { DatePicker } from '../DatePicker';
import { DeleteButton, ErrorText, Field, inputClass, Modal, primaryClass, secondaryClass } from '../ui';

const HANG = ['Vietnam Airlines', 'Vietjet Air', 'Bamboo Airways', 'Sun PhuQuoc Airways', 'Vietravel Airlines'];
const CHUYEN_TRONG = { flightNo: '', from: '', to: '', departDate: '', departTime: '', arriveDate: '', arriveTime: '' };
type Chuyen = typeof CHUYEN_TRONG;
type Khach = { name: string; ticketNo: string };
/** Phần điền sẵn của form: vé đang sửa, hoặc kết quả máy đọc còn thiếu. */
type NoiDungVe = Pick<FlightTicket, 'airline' | 'pnr' | 'passengers' | 'flights' | 'baggage' | 'note'>;
type KetQuaDoc = { ve: NoiDungVe; thieu: string | null; canhBao: string[] };
/** Bản gốc sale vừa dán, giữ trong hộp để đối chiếu và gửi kèm. Tải lại trang thì mất, sale chọn lại file. */
type BanGoc = { file: File | null; ten: string; canhBao: string[] };
const GUI_KEM_DUOC = /^(application\/pdf|image\/(jpeg|png|webp))$/;
const NHAN_FILE = '.pdf,.docx,.xlsx,image/jpeg,image/png,image/webp';

/** Vé máy bay của khách: sale dán ảnh, file hoặc link, máy chủ tự đọc; sale xem lại rồi gửi vào chat và đúng đơn tour của khách trong app. */
export function VeMayBayDialog({ conv, onClose }: { conv: Conversation; onClose: () => void }) {
  const key = `/conversations/${conv.id}/flight-tickets`;
  const { data: ds, error, mutate } = useSWR<FlightTicketList>(key, fetcher);
  const data = ds?.items;
  // 'moi' = nhập vé mới, có vé = đang sửa vé đó, null = xem danh sách.
  const [dangNhap, setDangNhap] = useState<{ ve: FlightTicket | null; dau: NoiDungVe | null; goc: BanGoc | null; thieu?: string } | null>(null);
  const [dangLuu, setDangLuu] = useState(false);
  const [themMoi, setThemMoi] = useState(false);
  const [goc, setGoc] = useState<Record<string, BanGoc>>({});
  const { data: tk } = useSWR<{ account: { isActive: boolean } | null }>(`/conversations/${conv.id}/app-account`, fetcher);
  const coApp = tk ? !!tk.account?.isActive : null;

  const daLuu = (v: FlightTicket, g: BanGoc | null) => {
    if (g) setGoc((x) => ({ ...x, [v.id]: g }));
    setThemMoi(false);
    setDangNhap(null);
    void mutate();
  };
  /** Đọc đủ thì lưu luôn để sale chỉ còn bấm Gửi; thiếu thì mở đúng phần cần bổ sung. */
  const docXong = async (k: KetQuaDoc, g: BanGoc) => {
    if (k.thieu) return setDangNhap({ ve: null, dau: k.ve, goc: g, thieu: k.thieu });
    daLuu(await post<FlightTicket>(key, k.ve), g);
  };

  return (
    <Modal
      title={dangNhap ? (dangNhap.ve ? 'Sửa vé máy bay' : 'Bổ sung phần còn thiếu') : 'Vé máy bay của khách'}
      subtitle={`Khách: ${conv.customer.name}`}
      onClose={onClose}
      width={640}
      footer={
        dangNhap ? (
          <div className="flex w-full justify-end gap-2">
            <button type="button" className={secondaryClass} disabled={dangLuu} onClick={() => setDangNhap(null)}>Quay lại</button>
            <button type="submit" form="form-ve" className={primaryClass} disabled={dangLuu}>{dangLuu ? 'Đang lưu...' : 'Lưu và xem trước'}</button>
          </div>
        ) : data?.length && !themMoi ? (
          <div className="flex w-full justify-end"><button type="button" className={secondaryClass} onClick={() => setThemMoi(true)}>Thêm vé khác</button></div>
        ) : undefined
      }
    >
      {dangNhap ? (
        <div className="flex flex-col gap-4">
          {dangNhap.thieu && <p role="status" className="rounded-lg bg-auto-soft p-3 text-sm text-amber-ink">Máy đã điền phần đọc được. Cần bổ sung: {dangNhap.thieu}.</p>}
          {dangNhap.goc && <XemGoc goc={dangNhap.goc} />}
          <FormVe duong={key} ve={dangNhap.ve} dau={dangNhap.dau} onDang={setDangLuu} onXong={(v) => daLuu(v, dangNhap.goc)} />
        </div>
      ) : error ? (
        <ErrorText>Không tải được vé của khách. Bạn đóng hộp rồi mở lại nhé.</ErrorText>
      ) : !data ? (
        <p className="py-6 text-center text-sm text-muted">Đang tải...</p>
      ) : !data.length || themMoi ? (
        <DanVe duong={key} onXong={docXong} onTuNhap={(g) => setDangNhap({ ve: null, dau: null, goc: g })} onQuayLai={data.length ? () => setThemMoi(false) : undefined} />
      ) : (
        <ul className="flex flex-col gap-4">
          {data.map((v) => <TheVe key={`${v.id}${goc[v.id]?.ten ?? ''}`} conv={conv} duong={key} ve={v} deals={ds!.deals} goc={goc[v.id]} coApp={coApp} onSua={() => setDangNhap({ ve: v, dau: v, goc: goc[v.id] ?? null })} onDoi={() => void mutate()} />)}
        </ul>
      )}
    </Modal>
  );
}

/** Chỗ dán vé: Ctrl+V ảnh, kéo thả hoặc chọn file, hoặc dán link. Máy chủ tự nhận ra loại file và từ chối thứ không phải vé. */
function DanVe({ duong, onXong, onTuNhap, onQuayLai }: { duong: string; onXong: (k: KetQuaDoc, g: BanGoc) => Promise<void>; onTuNhap: (g: BanGoc | null) => void; onQuayLai?: () => void }) {
  const [link, setLink] = useState('');
  const [dang, setDang] = useState('');
  const [loi, setLoi] = useState('');
  const [hong, setHong] = useState<BanGoc | null>(null);
  const [keo, setKeo] = useState(false);
  const idTep = useId();

  const doc = async (nguon: File | string) => {
    if (dang) return;
    const file = typeof nguon === 'string' ? null : nguon;
    const ten = file?.name ?? 'link đã dán';
    setLoi('');
    setHong(null);
    if (file && file.size > 20 * 1024 * 1024) return setLoi('File quá lớn, tối đa 20 MB');
    setDang(ten);
    try {
      const f = new FormData();
      if (file) f.append('file', file);
      else f.append('link', nguon as string);
      const k = await postForm<KetQuaDoc>(`${duong}/read`, f);
      await onXong(k, { file, ten, canhBao: k.canhBao });
    } catch (e) {
      setLoi(loiCua(e));
      setHong({ file, ten, canhBao: [] });
    } finally {
      setDang('');
    }
  };
  // Nghe Ctrl+V ở cả trang vì sale thường dán ngay khi hộp vừa mở, chưa bấm vào ô nào.
  const docRef = useRef(doc);
  docRef.current = doc;
  useEffect(() => {
    const dan = (e: ClipboardEvent) => {
      const f = e.clipboardData?.files[0];
      const chu = e.clipboardData?.getData('text').trim() ?? '';
      if (f) { e.preventDefault(); e.stopPropagation(); void docRef.current(f); }
      else if (/^https:\/\/\S+$/.test(chu)) { e.preventDefault(); setLink(chu); void docRef.current(chu); }
    };
    document.addEventListener('paste', dan, true);
    return () => document.removeEventListener('paste', dan, true);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div
        className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-4 py-8 text-center ${keo ? 'border-brand bg-fill' : 'border-line'}`}
        onDragOver={(e) => { e.preventDefault(); setKeo(true); }}
        onDragLeave={() => setKeo(false)}
        onDrop={(e) => { e.preventDefault(); setKeo(false); const f = e.dataTransfer.files[0]; if (f) void doc(f); }}
      >
        {dang ? (
          <p role="status" className="py-4 text-sm"><strong>Đang đọc vé...</strong><br /><span className="break-all text-muted">{dang}</span></p>
        ) : (
          <>
            <p className="text-sm"><strong>Dán ảnh vé (Ctrl+V)</strong> hoặc kéo file vào đây</p>
            <input id={idTep} type="file" accept={NHAN_FILE} className="peer sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void doc(f); }} />
            <label htmlFor={idTep} className={`${primaryClass} min-h-11 cursor-pointer peer-focus-visible:outline-2`}>Chọn ảnh hoặc file</label>
            <p className="text-xs text-muted">Ảnh, PDF, Word (.docx), Excel (.xlsx), tối đa 20 MB. Mỗi lần một vé của khách này.</p>
          </>
        )}
      </div>
      <form className="flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); if (link.trim()) void doc(link.trim()); }}>
        <div className="min-w-0 flex-1"><Field label="Hoặc dán link Google Docs, Google Sheets, OneDrive"><input type="url" value={link} maxLength={2000} disabled={!!dang} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/..." className={inputClass} /></Field></div>
        <button type="submit" className={`${secondaryClass} min-h-11`} disabled={!!dang || !link.trim()}>Đọc link</button>
      </form>
      <ErrorText>{loi}</ErrorText>
      <div className="flex flex-wrap justify-end gap-2">
        {hong && <button type="button" className="btn btn-ghost min-h-11" onClick={() => onTuNhap(hong)}>Đúng là vé, nhập giúp máy</button>}
        {onQuayLai && <button type="button" className={secondaryClass} disabled={!!dang} onClick={onQuayLai}>Quay lại</button>}
      </div>
    </div>
  );
}

/** Bản gốc sale dán, để đối chiếu với kết quả máy đọc. */
function XemGoc({ goc }: { goc: BanGoc }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!goc.file || !GUI_KEM_DUOC.test(goc.file.type)) return;
    const u = URL.createObjectURL(goc.file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [goc.file]);
  if (!url) return <p className="break-all text-xs text-muted">Đọc từ: {goc.ten}</p>;
  if (goc.file!.type === 'application/pdf') return <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary min-h-11 self-start">Mở file gốc để đối chiếu</a>;
  return <a href={url} target="_blank" rel="noreferrer" title="Mở ảnh lớn" className="block max-h-64 overflow-auto rounded-lg border border-line"><img src={url} alt="Ảnh vé gốc để đối chiếu" className="w-full" /></a>;
}

const ngayVN = (iso: string) => iso.split('-').reverse().join('/');

function TheVe({ conv, duong, ve, deals, goc, coApp, onSua, onDoi }: { conv: Conversation; duong: string; ve: FlightTicketList['items'][number]; deals: FlightTicketDeal[]; goc?: BanGoc; coApp: boolean | null; onSua: () => void; onDoi: () => void }) {
  const [tep, setTep] = useState<File | null>(() => (goc?.file && GUI_KEM_DUOC.test(goc.file.type) && !ve.sentAt ? goc.file : null));
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [hoiLai, setHoiLai] = useState('');
  const [xong, setXong] = useState(false);
  // Chưa chọn tay thì theo đơn đã gửi, rồi tới đơn khớp ngày bay (tính lại khi sale sửa vé).
  const [chon, setChon] = useState<string | null>(null);
  const donId = chon ?? [ve.dealId, ve.suggestedDealId].find((x) => deals.some((d) => d.id === x)) ?? '';
  const don = deals.find((d) => d.id === donId);
  const idTep = useId();

  const gui = async (confirm = false) => {
    setDang(true);
    setLoi('');
    setHoiLai('');
    try {
      const f = new FormData();
      if (tep) f.append('file', tep);
      if (donId) f.append('dealId', donId);
      if (confirm) f.append('confirm', 'true');
      await postForm(`${duong}/${ve.id}/send`, f);
      setTep(null);
      setXong(true);
      onDoi();
      void globalMutate((k) => typeof k === 'string' && (k === `/conversations/${conv.id}` || k.startsWith(`/conversations/${conv.id}/messages`)));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'OTHER_ACTIVE') setHoiLai(e.message);
      else setLoi(loiCua(e));
    } finally {
      setDang(false);
    }
  };
  const xoa = async () => {
    try {
      await del(`${duong}/${ve.id}`);
      onDoi();
    } catch (e) {
      setLoi(loiCua(e));
    }
  };

  return (
    <li className="rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <strong className="min-w-0 flex-1 text-sm">{ve.airline} · {ve.pnr}</strong>
        <span className="text-xs text-muted">{ve.sentAt ? `Đã gửi ${new Date(ve.sentAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}` : 'Chưa gửi'}</span>
      </div>
      {goc && !ve.sentAt && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-xs font-semibold text-muted">Bản gốc. Bạn đối chiếu tên, ngày giờ bay, mã đặt chỗ trước khi gửi</p>
          <XemGoc goc={goc} />
          {goc.canhBao.map((c) => <p key={c} className="rounded-lg bg-auto-soft p-3 text-sm text-amber-ink">{c}</p>)}
        </div>
      )}
      <p className="mt-3 text-xs font-semibold text-muted">{ve.sentAt ? 'Tin khách nhận nếu gửi lại' : 'Tin khách sẽ nhận'}</p>
      <p className="mt-1 whitespace-pre-line break-words rounded-lg bg-fill p-3 text-sm">{ve.preview}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <input id={idTep} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="peer sr-only" onChange={(e) => { setTep(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        <label htmlFor={idTep} className="btn btn-secondary min-h-11 cursor-pointer peer-focus-visible:outline-2">{tep ? 'Đổi file' : 'Kèm vé điện tử (PDF, ảnh)'}</label>
        {tep && <><span className="min-w-0 max-w-full break-all">{tep.name}</span><button type="button" className="btn btn-ghost min-h-11" onClick={() => setTep(null)}>Bỏ file</button></>}
      </div>
      {deals.length > 0 && (
        <div className="mt-4">
          <Field label="Vé này của tour nào">
            <select value={donId} disabled={dang} onChange={(e) => { setChon(e.target.value); setXong(false); }} className={inputClass}>
              <option value="" disabled>Chọn tour khách đã đặt</option>
              {deals.map((d) => <option key={d.id} value={d.id}>{d.departureDate ? `${ngayVN(d.departureDate)} · ` : ''}{d.tourName}</option>)}
            </select>
          </Field>
          {don && ve.mismatchDealIds.includes(don.id) && <p role="status" className="mt-2 rounded-lg bg-auto-soft p-3 text-sm text-amber-ink">Ngày bay không khớp ngày đi của tour này ({ngayVN(don.departureDate!)}). Bạn kiểm tra lại trước khi gửi.</p>}
        </div>
      )}
      <p className="mt-2 text-xs text-muted">
        {!deals.length ? 'Khách chưa có đơn tour nào nên chỉ nhận vé trong chat này. Có đơn rồi thì bạn mở lại, chọn tour và gửi lại.'
          : !don ? 'Chọn tour để vé nằm đúng trong đơn đó.'
          : !don.inApp ? 'Đơn này không đặt trong app nên khách chỉ nhận vé trong chat này.'
          : coApp === false ? 'Khách chưa dùng được tài khoản app nên chỉ nhận trong chat này. Có tài khoản thì vé đã gửi cũng hiện trong đơn tour.'
          : 'Khách nhận trong chat này và xem được trong đơn tour ở app.'}
      </p>
      <ErrorText>{loi}</ErrorText>
      {xong && !loi && !hoiLai && <p role="status" className="mt-2 text-sm font-medium">Đã gửi vé cho khách.</p>}
      {hoiLai ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-auto-soft p-3 text-sm text-amber-ink">
          <span className="min-w-0 flex-1 basis-48">{hoiLai}</span>
          <button type="button" className={secondaryClass} onClick={() => setHoiLai('')}>Để sau</button>
          <button type="button" className={primaryClass} onClick={() => void gui(true)}>Vẫn gửi</button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <DeleteButton label={`Xoá vé ${ve.pnr}`} onConfirm={() => void xoa()} />
          <button type="button" className={secondaryClass} disabled={dang} onClick={onSua}>Sửa</button>
          <button type="button" className={primaryClass} disabled={dang || (!don && deals.length > 0)} onClick={() => void gui()}>{dang ? 'Đang gửi...' : ve.sentAt ? 'Gửi lại' : 'Gửi cho khách'}</button>
        </div>
      )}
    </li>
  );
}

function FormVe({ duong, ve, dau, onDang, onXong }: { duong: string; ve: FlightTicket | null; dau: NoiDungVe | null; onDang: (v: boolean) => void; onXong: (v: FlightTicket) => void }) {
  const [airline, setAirline] = useState(dau?.airline ?? '');
  const [pnr, setPnr] = useState(dau?.pnr ?? '');
  const [chuyen, setChuyen] = useState<Chuyen[]>(dau?.flights.length ? dau.flights.map((f) => ({ ...CHUYEN_TRONG, ...f })) : [CHUYEN_TRONG]);
  const [khach, setKhach] = useState<Khach[]>(dau?.passengers.length ? dau.passengers.map((p) => ({ name: p.name, ticketNo: p.ticketNo ?? '' })) : [{ name: '', ticketNo: '' }]);
  const [baggage, setBaggage] = useState(dau?.baggage ?? '');
  const [note, setNote] = useState(dau?.note ?? '');
  const [loi, setLoi] = useState('');
  const idHang = useId();
  const suaChuyen = (i: number, d: Partial<Chuyen>) => setChuyen((ds) => ds.map((c, k) => (k === i ? { ...c, ...d } : c)));
  const suaKhach = (i: number, d: Partial<Khach>) => setKhach((ds) => ds.map((c, k) => (k === i ? { ...c, ...d } : c)));

  const luu = async (e: FormEvent) => {
    e.preventDefault();
    setLoi('');
    onDang(true);
    try {
      const body = { airline, pnr, flights: chuyen, passengers: khach, baggage, note };
      onXong(await (ve ? patch<FlightTicket>(`${duong}/${ve.id}`, body) : post<FlightTicket>(duong, body)));
    } catch (err) {
      setLoi(loiCua(err));
    } finally {
      onDang(false);
    }
  };

  return (
    <form id="form-ve" onSubmit={luu} className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Hãng bay">
          <input list={idHang} value={airline} maxLength={60} onChange={(e) => setAirline(e.target.value)} placeholder="Chọn hoặc gõ tên hãng" className={inputClass} />
          <datalist id={idHang}>{HANG.map((h) => <option key={h} value={h} />)}</datalist>
        </Field>
        <Field label="Mã đặt chỗ">
          <input value={pnr} maxLength={20} autoComplete="off" autoCapitalize="characters" onChange={(e) => setPnr(e.target.value.toUpperCase())} placeholder="ABC123" className={inputClass} />
        </Field>
      </div>

      {chuyen.map((c, i) => (
        <fieldset key={i} className="min-w-0 rounded-lg border border-line p-3">
          <legend className="px-1 text-sm font-semibold">{chuyen.length > 1 ? `Chuyến ${i + 1}` : 'Chuyến bay'}</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Số hiệu"><input value={c.flightNo} maxLength={12} onChange={(e) => suaChuyen(i, { flightNo: e.target.value.toUpperCase() })} placeholder="VN123" className={inputClass} /></Field>
            <Field label="Nơi đi"><input value={c.from} maxLength={80} onChange={(e) => suaChuyen(i, { from: e.target.value })} placeholder="TP.HCM (SGN)" className={inputClass} /></Field>
            <Field label="Nơi đến"><input value={c.to} maxLength={80} onChange={(e) => suaChuyen(i, { to: e.target.value })} placeholder="Hà Nội (HAN)" className={inputClass} /></Field>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <NgayGio ten="Cất cánh" ngay={c.departDate} gio={c.departTime} onNgay={(v) => suaChuyen(i, { departDate: v })} onGio={(v) => suaChuyen(i, { departTime: v })} />
            <NgayGio ten="Hạ cánh (không bắt buộc)" ngay={c.arriveDate} gio={c.arriveTime} trong={c.arriveTime ? 'Cùng ngày' : undefined} onNgay={(v) => suaChuyen(i, { arriveDate: v })} onGio={(v) => suaChuyen(i, { arriveTime: v })} phai />
          </div>
          {chuyen.length > 1 && <button type="button" className="btn btn-ghost mt-2 min-h-11" onClick={() => setChuyen((ds) => ds.filter((_, k) => k !== i))}>Bỏ chuyến này</button>}
        </fieldset>
      ))}
      {chuyen.length < 8 && <button type="button" className={`${secondaryClass} self-start`} onClick={() => setChuyen((ds) => [...ds, { ...CHUYEN_TRONG, from: ds[ds.length - 1].to, to: ds.length === 1 ? ds[0].from : '' }])}>{chuyen.length === 1 ? 'Thêm chuyến về' : 'Thêm chuyến bay'}</button>}

      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-2 text-sm font-semibold">Hành khách</legend>
        {khach.map((k, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_12rem_auto]">
            <input aria-label={`Họ tên hành khách ${i + 1}`} value={k.name} maxLength={100} onChange={(e) => suaKhach(i, { name: e.target.value })} placeholder="Họ tên đúng như trên vé" className={inputClass} />
            <input aria-label={`Số vé của hành khách ${i + 1}`} value={k.ticketNo} maxLength={30} onChange={(e) => suaKhach(i, { ticketNo: e.target.value })} placeholder="Số vé (nếu có)" className={inputClass} />
            {khach.length > 1 && <button type="button" aria-label={`Bỏ hành khách ${i + 1}`} className="btn btn-ghost min-h-11" onClick={() => setKhach((ds) => ds.filter((_, x) => x !== i))}>Bỏ</button>}
          </div>
        ))}
        {khach.length < 50 && <button type="button" className={`${secondaryClass} self-start`} onClick={() => setKhach((ds) => [...ds, { name: '', ticketNo: '' }])}>Thêm hành khách</button>}
      </fieldset>

      <Field label="Hành lý (không bắt buộc)"><input value={baggage} maxLength={200} onChange={(e) => setBaggage(e.target.value)} placeholder="7 kg xách tay, 20 kg ký gửi" className={inputClass} /></Field>
      <Field label="Lưu ý cho khách (không bắt buộc)"><textarea rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: có mặt tại sân bay trước 2 tiếng" className="w-full resize-y rounded-lg border border-field bg-surface px-3 py-2.5 text-sm font-normal" /></Field>
      <ErrorText>{loi}</ErrorText>
    </form>
  );
}

/** Giờ gõ dạng 24 giờ ("0830" tự thành "08:30"), vì ô giờ của trình duyệt có máy hiện AM/PM. */
function NgayGio({ ten, ngay, gio, trong, onNgay, onGio, phai }: { ten: string; ngay: string; gio: string; trong?: string; onNgay: (v: string) => void; onGio: (v: string) => void; phai?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-sm font-medium">{ten}</p>
      <div className="grid grid-cols-[1fr_5.5rem] gap-2">
        <DatePicker label={`Ngày ${ten.toLowerCase()}`} value={ngay} onChange={onNgay} placeholder={trong} alignRight={phai} />
        <input aria-label={`Giờ ${ten.toLowerCase()}`} inputMode="numeric" value={gio} maxLength={5} placeholder="08:30" className={inputClass}
          onChange={(e) => onGio(e.target.value.replace(/[^\d:]/g, ''))}
          onBlur={() => { const m = /^(\d{1,2}):?(\d{2})$/.exec(gio); if (m) onGio(`${m[1].padStart(2, '0')}:${m[2]}`); }} />
      </div>
    </div>
  );
}
