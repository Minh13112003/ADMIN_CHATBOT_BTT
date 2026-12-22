import { useState } from 'react';
import useSWR from 'swr';
import { API_URL, fetcher, loiCua, post } from '@/lib/api';

type Settings = { label: string; ips: string[]; enabled: boolean; createdAt: string | null; expiresAt?: string | null };
type ScanResult = { scanned: number; saved: number; nextCursor: string | null };
const button = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold hover:border-brand disabled:opacity-50';

export default function CustomerExportPage() {
  const { data, error, mutate } = useSWR<Settings>('/customer-export/settings', fetcher);
  const [label, setLabel] = useState<string>();
  const [ips, setIps] = useState<string>();
  const [days, setDays] = useState(90);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [running, setRunning] = useState(false);
  const [totals, setTotals] = useState({ scanned: 0, saved: 0 });
  const [cursor, setCursor] = useState<string | null>(null);

  async function create() {
    setBusy(true); setKey(''); setMessage('');
    try {
      const result = await post<{apiKey: string}>('/customer-export/key', {
        label: label ?? data?.label ?? '',
        days,
        ips: (ips ?? data?.ips.join(', ') ?? '').split(/[\s,;]+/).filter(Boolean),
      });
      setKey(result.apiKey); await mutate(); setMessage('Đã cấp khóa API mới. Hãy sao chép để lưu ở máy chủ được cấp quyền.');
    } catch (e) { setMessage(loiCua(e)); } finally { setBusy(false); }
  }
  async function revoke() {
    setBusy(true); setMessage('');
    try { await post('/customer-export/revoke'); setKey(''); await mutate(); setMessage('Đã thu hồi quyền truy cập.'); }
    catch (e) { setMessage(loiCua(e)); } finally { setBusy(false); }
  }
  async function scan() {
    setRunning(true); setMessage('');
    let next = cursor;
    let tally = next ? totals : { scanned: 0, saved: 0 };
    try {
      do {
        const result: ScanResult = await post('/customer-export/scan', next ? { cursor: next } : {});
        tally = { scanned: tally.scanned + result.scanned, saved: tally.saved + result.saved };
        next = result.nextCursor; setCursor(next); setTotals(tally);
      } while (next);
      setMessage('Đã quét xong tin nhắn cũ.');
    } catch (e) { setMessage(loiCua(e)); } finally { setRunning(false); }
  }

  if (!data) return <main className="p-6">{error ? loiCua(error) : 'Đang tải...'}</main>;
  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <div><h1 className="text-xl font-bold">API khách hàng</h1><p className="mt-1 text-sm text-muted">Cập nhật số điện thoại từ tin khách và cấp quyền đọc dữ liệu cho hệ thống đối tác.</p></div>
    {message && <p role="status" className="rounded-lg border border-line bg-surface p-3 text-sm">{message}</p>}
    <section className="rounded-xl border border-line bg-surface p-4 space-y-3">
      <h2 className="font-bold">Nhận diện số điện thoại</h2>
      <p className="text-sm text-muted">Tin khách mới được kiểm tra tự động. Hệ thống chỉ điền số vào hồ sơ đang trống; số đã lưu và số thuộc khách khác được giữ nguyên.</p>
      <div className="flex flex-wrap items-center gap-3"><button className={button} disabled={running} onClick={scan}>{running?'Đang quét...':cursor?'Tiếp tục quét':'Quét tin nhắn cũ'}</button>
      <span className="text-sm text-muted">Đã kiểm tra {totals.scanned.toLocaleString('vi-VN')} tin · Cập nhật {totals.saved.toLocaleString('vi-VN')} khách</span></div>
    </section>
    <section className="rounded-xl border border-line bg-surface p-4 space-y-4">
      <div className="flex justify-between items-center"><h2 className="font-bold">Quyền truy cập API</h2><span className={data.enabled?'text-green-500 text-sm font-semibold':'text-muted text-sm'}>{data.enabled?'Đang hoạt động':'Chưa cấp quyền'}</span></div>
      <label className="block text-sm">Tên hệ thống<input className="block w-full mt-1" value={label??data.label} onChange={e=>setLabel(e.target.value)} placeholder="Website đối tác" maxLength={100}/></label>
      <label className="block text-sm">IP máy chủ được phép truy cập<textarea className="block w-full mt-1" rows={2} value={ips??data.ips.join(', ')} onChange={e=>setIps(e.target.value)} placeholder="Nhập IP cố định, cách nhau bằng dấu phẩy"/></label>
      <label className="block text-sm">Thời hạn khóa API (ngày)<input className="block w-full mt-1" type="number" min={1} max={365} value={days} onChange={e=>setDays(Number(e.target.value))}/></label>
      {data.expiresAt && <p className="text-sm text-muted">Hạn sử dụng: {new Date(data.expiresAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'})}</p>}
      <p className="text-xs text-muted">Cần IP máy chủ thực tế của hệ thống được cấp quyền. Khóa API chỉ dùng ở backend đối tác qua HTTPS.</p>
      <div className="flex flex-wrap gap-2">
        <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy || !Number.isInteger(days) || days<1 || days>365 || !(label??data.label).trim() || !(ips??data.ips.join(', ')).trim()} onClick={create}>{data.enabled?'Đổi khóa API (vô hiệu khóa cũ)':'Cấp khóa API'}</button>
        {data.enabled && <button className={button} disabled={busy} onClick={revoke}>Thu hồi quyền truy cập</button>}
      </div>
      {key && <div className="rounded-lg border border-line bg-fill p-3 space-y-2"><p className="font-semibold text-sm">Khóa API mới · chỉ hiện một lần</p><input aria-label="Khóa API mới" className="w-full font-mono text-xs" readOnly value={key}/><button className={button} onClick={async()=>{try{await navigator.clipboard.writeText(key);setMessage('Đã sao chép khóa.');}catch{setMessage('Hãy chọn và sao chép khóa trong ô bên trên.');}}}>Sao chép khóa</button><button className={button+' ml-2'} onClick={()=>setKey('')}>Ẩn khóa</button></div>}
    </section>
    <section className="rounded-xl border border-line bg-surface p-4 space-y-3">
      <h2 className="font-bold">Thông tin kết nối</h2>
      <div className="rounded-lg bg-fill p-3 font-mono text-xs break-all">GET {API_URL || window.location.origin}/api/v1/external/customers?limit=100</div>
      <div className="rounded-lg bg-fill p-3 font-mono text-xs break-all">Authorization: Bearer &lt;API_KEY&gt;</div>
      <p className="text-sm text-muted">Kết quả gồm ID khách hàng, tên, số điện thoại, trạng thái xác minh, kênh liên hệ và thời điểm cập nhật. Tối đa 100 khách mỗi lần. Dùng nextCursor để đọc trang tiếp theo.</p>
    </section>
  </main>;
}
