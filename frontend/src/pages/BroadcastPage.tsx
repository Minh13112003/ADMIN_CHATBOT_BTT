import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import useSWR from 'swr';
import { AnhKhach, Dialog, ErrorText, inputClass, primaryClass, secondaryClass } from '@/components/ui';
import { fetcher, loiCua, postForm } from '@/lib/api';
import { CHANNEL, CHANNEL_LIST, dinhDangSo, thoiGianTruoc } from '@/lib/labels';
import type { Channel } from '@/lib/types';

type Khach = {
  id: string;
  channel: Channel;
  lastCustomerMessageAt: string | null;
  lastMessageAt: string;
  blockedReason: string | null;
  customer: { id: string; name: string; phone: string | null; avatarUrl: string | null };
};
type LanGui = { id: string; createdByName: string; text: string; imageName: string | null; status: 'RUNNING' | 'DONE'; total: number; sent: number; failed: number; createdAt: string; finishedAt: string | null };
type ChiTiet = LanGui & { recipients: { id: string; conversationId: string; customerName: string; channel: Channel; status: 'PENDING' | 'SENT' | 'FAILED'; error: string | null; sentAt: string | null }[] };

const TOI_DA_CHU = 1000;
const TOI_DA_KHACH = 500;
/** "Nhắn 2 ngày trước" / "Nhắn vừa xong". */
const nhanLuc = (iso: string) => { const t = thoiGianTruoc(iso); return t === 'Vừa xong' ? 'Nhắn vừa xong' : `Nhắn ${t} trước`; };
const luc = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/**
 * Gửi quảng cáo đồng loạt (2026-11-30, thiết kế theo đề bài Stitch + nguyên tắc TasteSkill): chọn khách bằng ô đánh dấu
 * (ảnh, tên, nền tảng), soạn chữ + 1 ảnh, xem trước rồi gửi. Zalo gửi bằng tin truyền thông; Facebook chỉ khách nhắn trong 24 giờ.
 */
export default function BroadcastPage() {
  const [kenh, setKenh] = useState<Channel | ''>('');
  const [go, setGo] = useState('');
  const [tim, setTim] = useState('');
  useEffect(() => {
    const h = setTimeout(() => setTim(go.trim()), 300);
    return () => clearTimeout(h);
  }, [go]);
  const qs = new URLSearchParams({ ...(kenh ? { channel: kenh } : {}), ...(tim ? { search: tim } : {}) }).toString();
  const { data: ds, error, isLoading } = useSWR<Khach[]>(`/broadcasts/recipients${qs ? `?${qs}` : ''}`, fetcher);
  const { data: lichSu, error: loiLichSu, mutate: taiLichSu } = useSWR<LanGui[]>('/broadcasts', fetcher, {
    refreshInterval: (d) => (d?.some((b) => b.status === 'RUNNING') ? 3000 : 0),
  });

  // Giữ cả thông tin khách đã chọn để vẫn đếm, xem trước đúng khi đổi bộ lọc.
  const [chon, setChon] = useState<Map<string, Khach>>(new Map());
  const [chu, setChu] = useState('');
  const [anh, setAnh] = useState<File | null>(null);
  const anhXem = useMemo(() => (anh ? URL.createObjectURL(anh) : null), [anh]);
  useEffect(() => () => { if (anhXem) URL.revokeObjectURL(anhXem); }, [anhXem]);
  const oChonAnh = useRef<HTMLInputElement>(null);
  const [loiAnh, setLoiAnh] = useState('');
  const [soan, setSoan] = useState(false);
  const [trangThai, setTrangThai] = useState('ALL');
  const danhSach = lichSu?.filter((b) => trangThai === 'ALL' || b.status === trangThai);
  const [xacNhan, setXacNhan] = useState(false);
  const [xem, setXem] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState('');

  const guiDuoc = (ds ?? []).filter((k) => !k.blockedReason);
  const tatCaDangHien = guiDuoc.length > 0 && guiDuoc.every((k) => chon.has(k.id));
  const doiTatCa = () =>
    setChon((c) => {
      const m = new Map(c);
      if (tatCaDangHien) guiDuoc.forEach((k) => m.delete(k.id));
      else for (const k of guiDuoc) { if (m.size >= TOI_DA_KHACH) break; m.set(k.id, k); }
      return m;
    });
  const doiMot = (k: Khach) =>
    setChon((c) => {
      const m = new Map(c);
      if (m.has(k.id)) m.delete(k.id);
      else if (m.size < TOI_DA_KHACH) m.set(k.id, k);
      return m;
    });
  const theoKenh = useMemo(() => {
    const dem: Partial<Record<Channel, number>> = {};
    for (const k of chon.values()) dem[k.channel] = (dem[k.channel] ?? 0) + 1;
    return dem;
  }, [chon]);

  const chonAnh = (f: File | undefined) => {
    setLoiAnh('');
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setLoiAnh('Chỉ nhận ảnh JPG, PNG hoặc WebP');
    if (f.size > 10 * 1024 * 1024) return setLoiAnh('Ảnh tối đa 10 MB');
    setAnh(f);
  };

  const loiSoan = !chu.trim() ? 'Nhập nội dung quảng cáo' : chu.length > TOI_DA_CHU ? `Nội dung tối đa ${TOI_DA_CHU} ký tự` : !chon.size ? 'Chọn ít nhất 1 khách' : '';

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-6 max-md:p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Chiến dịch gửi hàng loạt</h1>
        <button type="button" className={primaryClass} onClick={() => setSoan(true)}>+ Tạo chiến dịch</button>
      </header>
      <div className="grid gap-3 sm:grid-cols-3">
        {([
          ['Chiến dịch gần đây', lichSu?.length],
          ['Tin gửi thành công', lichSu?.reduce((n, b) => n + b.sent, 0)],
          ['Tin gửi lỗi', lichSu?.reduce((n, b) => n + b.failed, 0)],
        ] as const).map(([ten, so]) => (
          <div key={ten} className="rounded-lg border border-line bg-surface px-5 py-4">
            <p className="text-sm text-muted">{ten}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{so?.toLocaleString('vi-VN') ?? '—'}</p>
          </div>
        ))}
      </div>
      {thongBao && <p role="status" className="rounded-lg border border-line bg-green-soft px-4 py-3 text-sm text-green-ink">{thongBao}</p>}

      {soan && <Dialog title="Tạo chiến dịch mới" variant="drawer" drawerWidth={540} onClose={() => setSoan(false)}>
      <div className="grid min-w-0 gap-4">
        {/* Chọn khách nhận */}
        <section aria-labelledby="chon-khach" className="min-w-0 rounded-xl border border-line bg-surface">
          <div className="flex flex-col gap-3 border-b border-line p-4">
            <h2 id="chon-khach" className="font-semibold">Chọn khách nhận</h2>
            <label className="flex min-h-11 items-center gap-2 rounded-lg border border-field bg-surface px-3">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input value={go} onChange={(e) => setGo(e.target.value)} placeholder="Tìm tên hoặc số điện thoại" aria-label="Tìm khách" className="min-w-0 flex-1 bg-transparent text-sm" />
            </label>
            <div role="group" aria-label="Lọc theo nền tảng" className="flex gap-0.5 rounded-lg bg-fill p-0.5">
              {(['', ...CHANNEL_LIST] as (Channel | '')[]).map((k) => (
                <button
                  key={k || 'all'}
                  type="button"
                  aria-pressed={kenh === k}
                  onClick={() => setKenh(k)}
                  className={`min-h-9 flex-auto rounded-md px-2 text-[0.8125rem] font-medium transition-colors ${kenh === k ? 'bg-surface text-ink ring-1 ring-line' : 'text-muted hover:text-ink'}`}
                >
                  {k ? CHANNEL[k].short : 'Tất cả'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-h-12 items-center gap-3 border-b border-line px-4">
            <input id="chon-tat-ca" type="checkbox" checked={tatCaDangHien} disabled={!guiDuoc.length} onChange={doiTatCa} className="size-[18px] accent-[var(--color-brand-button)]" />
            <label htmlFor="chon-tat-ca" className="flex-1 text-sm">Chọn tất cả{ds ? ` (${guiDuoc.length})` : ''}</label>
            <span className="text-sm text-muted">
              Đã chọn <strong className="text-ink">{chon.size}</strong> khách
            </span>
            {chon.size > 0 && (
              <button type="button" onClick={() => setChon(new Map())} className="btn btn-ghost btn-sm">Bỏ chọn</button>
            )}
          </div>

          <ul className="max-h-60 divide-y divide-line-soft overflow-y-auto" aria-label="Danh sách khách">
            {isLoading && <li role="status" className="p-6 text-center text-sm text-muted">Đang tải danh sách khách...</li>}
            {error && <li role="alert" className="p-6 text-center text-sm text-brand-text">Không tải được danh sách khách.</li>}
            {ds?.length === 0 && <li className="p-8 text-center text-sm text-muted">Không có khách nào khớp bộ lọc.</li>}
            {ds?.map((k) => {
              const da = chon.has(k.id);
              const khoa = !!k.blockedReason;
              return (
                <li key={k.id}>
                  <label className={`flex min-h-14 items-center gap-3 px-4 py-2 ${khoa ? 'cursor-not-allowed opacity-55' : 'cursor-pointer hover:bg-fill'} ${da ? 'bg-brand-faint' : ''}`}>
                    <input type="checkbox" checked={da} disabled={khoa} onChange={() => doiMot(k)} className="size-[18px] shrink-0 accent-[var(--color-brand-button)]" aria-label={`Chọn ${k.customer.name}`} />
                    <AnhKhach ten={k.customer.name} anh={k.customer.avatarUrl} className="grid size-9 shrink-0 place-items-center rounded-full bg-neutral-soft text-sm font-semibold text-neutral-ink" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{k.customer.name}</span>
                      <span className="block truncate text-xs text-muted">{khoa ? k.blockedReason : dinhDangSo(k.customer.phone)}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className={`rounded-md px-1.5 py-px text-[0.6875rem] font-semibold ${CHANNEL[k.channel].className}`}>{CHANNEL[k.channel].short}</span>
                      {k.lastCustomerMessageAt && <span className="text-[0.6875rem] text-muted">{nhanLuc(k.lastCustomerMessageAt)}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Nội dung */}
        <section aria-labelledby="noi-dung" className="min-w-0 rounded-xl border border-line bg-surface">
          <div className="flex flex-col gap-4 p-4">
            <h2 id="noi-dung" className="font-semibold">Nội dung quảng cáo</h2>
            <div>
              <textarea
                value={chu}
                onChange={(e) => setChu(e.target.value)}
                rows={6}
                maxLength={TOI_DA_CHU}
                aria-label="Nội dung quảng cáo"
                placeholder={'Dòng đầu là tiêu đề (Zalo hiện in đậm)\nVí dụ: Ưu đãi Tết 2027\nGiảm 2 triệu cho tour Nhật Bản khởi hành tháng 2...'}
                className={`${inputClass} min-h-36 resize-y py-2.5 leading-normal`}
              />
              <p className={`mt-1 text-right text-xs ${chu.length > TOI_DA_CHU * 0.9 ? 'text-brand-text' : 'text-muted'}`}>{chu.length}/{TOI_DA_CHU}</p>
            </div>

            <div>
              <input ref={oChonAnh} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { chonAnh(e.target.files?.[0]); e.target.value = ''; }} />
              {anhXem ? (
                <div className="flex items-center gap-3 rounded-lg border border-line p-2">
                  <img src={anhXem} alt="" className="size-16 rounded-md object-cover" />
                  <span className="min-w-0 flex-1 truncate text-sm">{anh?.name}</span>
                  <button type="button" onClick={() => setAnh(null)} aria-label="Bỏ ảnh" className="btn btn-ghost btn-icon btn-sm">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => oChonAnh.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); chonAnh(e.dataTransfer.files?.[0]); }}
                  className="flex min-h-20 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-field px-3 py-3 text-sm text-muted hover:border-muted hover:text-ink"
                >
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></svg>
                  Kéo thả hoặc chọn ảnh (JPG, PNG, WebP)
                </button>
              )}
              <ErrorText>{loiAnh}</ErrorText>
            </div>

            {(chu.trim() || anhXem) && (
              <div className="rounded-lg bg-page p-3">
                <p className="mb-2 text-xs text-muted">Khách sẽ thấy</p>
                <div className="ml-auto max-w-[85%] overflow-hidden rounded-[14px_14px_4px_14px] bg-brand-button text-sm text-white">
                  {anhXem && <img src={anhXem} alt="" className="max-h-48 w-full object-cover" />}
                  {chu.trim() && <p className="whitespace-pre-line break-words px-3 py-2">{chu.trim()}</p>}
                </div>
              </div>
            )}

            {(theoKenh.ZALO || theoKenh.FACEBOOK) && (
              <ul className="space-y-1 text-xs text-muted">
                {!!theoKenh.ZALO && <li>Zalo ({theoKenh.ZALO} khách): gửi bằng tin truyền thông, dòng đầu làm tiêu đề, trong hạn mức gói OA. Khách chưa quan tâm OA sẽ báo lỗi riêng.</li>}
                {!!theoKenh.FACEBOOK && <li>Facebook ({theoKenh.FACEBOOK} khách): chỉ gửi được cho khách nhắn trong 24 giờ gần đây.</li>}
              </ul>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" disabled={!!loiSoan} title={loiSoan || undefined} onClick={() => setXacNhan(true)} className={`${primaryClass} flex-1`}>
                {chon.size ? `Gửi cho ${chon.size} khách` : 'Gửi quảng cáo'}
              </button>
              <button type="button" disabled={!chu && !anh && !chon.size} onClick={() => { setChu(''); setAnh(null); setChon(new Map()); }} className={secondaryClass}>
                Làm lại
              </button>
            </div>
          </div>
        </section>
      </div>

      </Dialog>}

      {/* Lần gửi gần đây */}
      <section aria-labelledby="lich-su" className="min-w-0 rounded-xl border border-line bg-surface">
        <h2 id="lich-su" className="border-b border-line px-4 py-3 font-semibold">Lần gửi gần đây</h2>
        <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
          {([['ALL', 'Tất cả'], ['RUNNING', 'Đang gửi'], ['DONE', 'Hoàn tất']] as const).map(([id, ten]) => (
            <button key={id} type="button" aria-pressed={trangThai === id} onClick={() => setTrangThai(id)}
              className={`btn btn-sm ${trangThai === id ? 'bg-brand-soft text-brand-text' : 'btn-ghost'}`}>{ten}</button>
          ))}
        </div>
        {loiLichSu && <p role="alert" className="p-4 text-brand-text">Không tải được lịch sử gửi.</p>}
        {!loiLichSu && !lichSu && <p role="status" className="p-6 text-center text-sm text-muted">Đang tải...</p>}
        {danhSach?.length === 0 && <p className="p-8 text-center text-sm text-muted">Chưa có chiến dịch trong danh sách này.</p>}
        {!!danhSach?.length && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-4 py-2.5 font-medium">Thời gian</th>
                  <th className="px-4 py-2.5 font-medium">Người gửi</th>
                  <th className="px-4 py-2.5 font-medium">Nội dung</th>
                  <th className="px-4 py-2.5 text-right font-medium">Số khách</th>
                  <th className="px-4 py-2.5 font-medium">Kết quả</th>
                  <th className="px-4 py-2.5"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {danhSach.map((b) => (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-muted">{luc(b.createdAt)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">{b.createdByName}</td>
                    <td className="max-w-[22rem] px-4 py-2.5"><span className="line-clamp-1 break-all">{b.imageName ? '[Ảnh] ' : ''}{b.text}</span></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{b.total}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {b.status === 'RUNNING' ? (
                        <span className="text-muted">Đang gửi {b.sent + b.failed}/{b.total}</span>
                      ) : (
                        <>
                          <span className="text-green-ink">{b.sent} thành công</span>
                          {b.failed > 0 && <span className="text-brand-text"> · {b.failed} lỗi</span>}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-1.5 text-right">
                      <button type="button" onClick={() => setXem(b.id)} className="btn btn-ghost btn-sm">Xem chi tiết</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {xacNhan && (
        <XacNhanGui
          chu={chu}
          anh={anh}
          ids={[...chon.keys()]}
          theoKenh={theoKenh}
          onClose={() => setXacNhan(false)}
          onXong={(so) => {
            setXacNhan(false);
            setSoan(false);
            setChon(new Map());
            setChu('');
            setAnh(null);
            setThongBao(`Đang gửi cho ${so} khách. Kết quả hiện ở mục "Lần gửi gần đây".`);
            void taiLichSu();
          }}
        />
      )}
      {xem && <ChiTietDialog id={xem} onClose={() => setXem(null)} />}
    </main>
  );
}

function XacNhanGui({ chu, anh, ids, theoKenh, onClose, onXong }: { chu: string; anh: File | null; ids: string[]; theoKenh: Partial<Record<Channel, number>>; onClose: () => void; onXong: (so: number) => void }) {
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const gui = async () => {
    setDang(true);
    setLoi('');
    try {
      const f = new FormData();
      f.append('text', chu.trim());
      f.append('conversationIds', JSON.stringify(ids));
      if (anh) f.append('image', anh);
      const r = await postForm<{ total: number }>('/broadcasts', f);
      onXong(r.total);
    } catch (e) {
      setLoi(loiCua(e));
      setDang(false);
    }
  };
  return (
    <Dialog title="Gửi quảng cáo" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          Gửi nội dung này cho <strong>{ids.length} khách</strong>
          {anh ? ' kèm 1 ảnh' : ''}? Tin đã gửi không thu hồi được trên Zalo và Facebook.
        </p>
        <ul className="flex flex-wrap gap-1.5">
          {(Object.entries(theoKenh) as [Channel, number][]).map(([k, so]) => (
            <li key={k} className={`rounded-md px-2 py-0.5 text-xs font-semibold ${CHANNEL[k].className}`}>{CHANNEL[k].short}: {so}</li>
          ))}
        </ul>
        <ErrorText>{loi}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryClass}>Huỷ</button>
          <button type="button" disabled={dang} onClick={() => void gui()} className={primaryClass}>{dang ? 'Đang gửi...' : `Gửi cho ${ids.length} khách`}</button>
        </div>
      </div>
    </Dialog>
  );
}

function ChiTietDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error } = useSWR<ChiTiet>(`/broadcasts/${id}`, fetcher, { refreshInterval: (d) => (d?.status === 'RUNNING' ? 3000 : 0) });
  return (
    <Dialog title="Chi tiết lần gửi" onClose={onClose}>
      {!data && !error && <p role="status" className="text-sm text-muted">Đang tải...</p>}
      {error && <p role="alert" className="text-sm text-brand-text">Không tải được chi tiết.</p>}
      {data && (
        <div className="flex flex-col gap-3">
          <p className="whitespace-pre-line break-words rounded-lg bg-page p-3 text-sm">{data.text}</p>
          <p className="text-sm text-muted">
            {data.createdByName} · {luc(data.createdAt)} · <span className="text-green-ink">{data.sent} thành công</span>
            {data.failed > 0 && <span className="text-brand-text"> · {data.failed} lỗi</span>}
            {data.status === 'RUNNING' && ' · đang gửi'}
          </p>
          <ul className="max-h-[50vh] divide-y divide-line-soft overflow-y-auto rounded-lg border border-line">
            {data.recipients.map((r) => (
              <li key={r.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <Link to={`/inbox?c=${r.conversationId}`} className="font-medium hover:underline">{r.customerName}</Link>
                  {r.error && <span className="block text-xs text-brand-text">{r.error}</span>}
                </span>
                <span className={`shrink-0 rounded-md px-1.5 py-px text-[0.6875rem] font-semibold ${CHANNEL[r.channel].className}`}>{CHANNEL[r.channel].short}</span>
                <span className={`w-20 shrink-0 text-right text-xs ${r.status === 'SENT' ? 'text-green-ink' : r.status === 'FAILED' ? 'text-brand-text' : 'text-muted'}`}>
                  {r.status === 'SENT' ? 'Đã gửi' : r.status === 'FAILED' ? 'Lỗi' : 'Đang chờ'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
