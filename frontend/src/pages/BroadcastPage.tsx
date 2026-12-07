import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Link, useSearchParams } from 'react-router';
import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import { AnhKhach, Dialog, ErrorText, inputClass, primaryClass, secondaryClass, UnderlineTabs } from '@/components/ui';
import BaiVietZalo from '@/components/BaiVietZalo';
import { api, del, fetcher, linkTep, loiCua, postForm } from '@/lib/api';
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
type LanGui = { id: string; createdByName: string; text: string; imageName: string | null; status: 'RUNNING' | 'DONE'; total: number; sent: number; failed: number; createdAt: string; finishedAt: string | null; interested: number; interestRate: number | null };
type ChiTiet = LanGui & { interestDays: number; recipients: { id: string; conversationId: string; customerName: string; channel: Channel; status: 'PENDING' | 'SENT' | 'FAILED'; error: string | null; sentAt: string | null; repliedAt: string | null; replyText: string | null }[] };
type Mau = { id: string; createdByName: string; text: string; image: { url: string; name: string } | null; useCount: number; lastUsedAt: string | null; createdAt: string; updatedAt: string; canDelete: boolean };
/** Ảnh đang soạn: ảnh mới chọn từ máy, hoặc ảnh của mẫu đã lưu (gửi lại không cần tải lên lần nữa). */
type Anh = { kieu: 'file'; file: File; url: string } | { kieu: 'mau'; mauId: string; url: string; name: string };
type Tab = 'soan' | 'mau' | 'lich-su' | 'bai-viet';
type TrangKhach = { items: Khach[]; total: number; sendable: number; hasMore: boolean };
/** Tải dần danh sách khách (chủ dự án chốt 2026-12-01): mỗi lần 30 người, kéo tới cuối thì tải tiếp. */
const MOI_LAN = 30;
type DatChon = Dispatch<SetStateAction<Map<string, Khach>>>;

const TOI_DA_CHU = 1000;
const TOI_DA_TIEU_DE = 100;
/** Nội dung ví dụ hiện ở khung xem trước khi chưa soạn gì, để sale biết nên viết thế nào. */
const VI_DU = {
  tieuDe: 'Ưu đãi Tết 2027: giảm đến 2 triệu tour Nhật Bản',
  noiDung: 'Tour Nhật Bản 6N5Đ mùa hoa anh đào, khởi hành tháng 2 và 3/2027.\nBay thẳng, khách sạn 4 sao, đã gồm visa và bảo hiểm.\nĐặt trước 15/12 giảm ngay 2.000.000đ mỗi khách.\nNhắn tin cho BenThanh Tourist để được giữ chỗ!',
};
const TOI_DA_KHACH = 500;
/** "Nhắn 2 ngày trước" / "Nhắn vừa xong". */
const nhanLuc = (iso: string) => { const t = thoiGianTruoc(iso); return t === 'Vừa xong' ? 'Nhắn vừa xong' : `Nhắn ${t} trước`; };
const truoc = (iso: string) => { const t = thoiGianTruoc(iso); return t === 'Vừa xong' ? 'vừa xong' : `${t} trước`; };
const luc = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/** Như tin truyền thông Zalo: dòng đầu là tiêu đề, phần còn lại là nội dung. */
const tach = (chu: string) => {
  const t = chu.trim();
  const i = t.indexOf('\n');
  return i < 0 ? { tieuDe: t, noiDung: '' } : { tieuDe: t.slice(0, i).trim(), noiDung: t.slice(i + 1).trim() };
};
const IconTim = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="shrink-0 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);

/**
 * Gửi quảng cáo đồng loạt (2026-11-30, làm lại theo phản hồi chủ dự án): soạn trước, xem trước ngay bên cạnh, chọn khách ở dưới
 * (mặc định không chọn ai). Chưa chọn khách thì nút chính là "Lưu mẫu"; gửi xong nội dung cũng tự lưu thành mẫu dùng chung cả công ty.
 */
export default function BroadcastPage() {
  const [params, setParams] = useSearchParams();
  const p = params.get('tab');
  const tab: Tab = p === 'mau' || p === 'lich-su' || p === 'bai-viet' ? p : 'soan';

  const { data: lichSu, error: loiLichSu, mutate: taiLichSu } = useSWR<LanGui[]>('/broadcasts', fetcher, {
    refreshInterval: (d) => (d?.some((b) => b.status === 'RUNNING') ? 3000 : 0),
  });
  const { data: mau, error: loiMau, mutate: taiMau } = useSWR<Mau[]>('/broadcasts/templates', fetcher);

  const [tieuDe, setTieuDe] = useState('');
  const [noiDung, setNoiDung] = useState('');
  const [anh, setAnh] = useState<Anh | null>(null);
  const [tuMau, setTuMau] = useState<Mau | null>(null);
  const [chon, setChon] = useState<Map<string, Khach>>(new Map());
  const [thongBao, setThongBao] = useState('');
  const doiTab = (t: Tab) => { setThongBao(''); setParams(t === 'soan' ? {} : { tab: t }, { replace: true }); };

  const datAnh = (a: Anh | null) =>
    setAnh((cu) => {
      if (cu?.kieu === 'file') URL.revokeObjectURL(cu.url);
      return a;
    });
  const lamLai = () => { setTieuDe(''); setNoiDung(''); datAnh(null); setTuMau(null); setChon(new Map()); };
  const dungMau = (m: Mau) => {
    const t = tach(m.text);
    setTieuDe(t.tieuDe);
    setNoiDung(t.noiDung);
    datAnh(m.image ? { kieu: 'mau', mauId: m.id, url: linkTep(m.image.url), name: m.image.name } : null);
    setTuMau(m);
    setThongBao('');
    doiTab('soan');
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="flex w-full min-w-0 flex-col">
      <header className="px-6 pt-6 max-sm:px-4 max-sm:pt-4">
        <h1 className="text-2xl font-semibold">Nội dung &amp; Quảng cáo</h1>
        <p className="mt-1 text-sm text-muted">Soạn quảng cáo gửi khách và xem các bài đã đăng trên Zalo OA. Muốn gửi link bài cho khách, vào hội thoại của khách, mở menu ⋯ rồi chọn "Tìm bài viết Zalo".</p>
      </header>
      <div className="mt-4">
        <UnderlineTabs<Tab>
          label="Nội dung & Quảng cáo"
          value={tab}
          onChange={doiTab}
          items={[
            { key: 'soan', label: 'Soạn quảng cáo' },
            { key: 'mau', label: <>Mẫu đã lưu{mau?.length ? <span className="text-xs font-normal text-muted">{mau.length}</span> : null}</> },
            { key: 'lich-su', label: 'Lịch sử gửi' },
            { key: 'bai-viet', label: 'Bài viết Zalo' },
          ]}
        />
      </div>
      {thongBao && <p role="status" className="mx-6 mt-4 rounded-lg border border-line bg-green-soft px-4 py-3 text-sm text-green-ink max-sm:mx-4">{thongBao}</p>}

      {tab === 'soan' && (
        <Soan
          tieuDe={tieuDe}
          setTieuDe={setTieuDe}
          noiDung={noiDung}
          setNoiDung={setNoiDung}
          anh={anh}
          datAnh={datAnh}
          tuMau={tuMau}
          boMau={() => setTuMau(null)}
          chon={chon}
          setChon={setChon}
          lamLai={lamLai}
          onLuu={() => {
            lamLai();
            setThongBao('Đã lưu mẫu. Mở tab "Mẫu đã lưu" để dùng lại.');
            void taiMau();
          }}
          onGui={(so) => {
            lamLai();
            doiTab('lich-su');
            setThongBao(`Đang gửi cho ${so} khách, nội dung đã lưu vào "Mẫu đã lưu". Kết quả từng khách hiện bên dưới.`);
            void taiLichSu();
            void taiMau();
          }}
        />
      )}
      {tab === 'mau' && <DanhSachMau mau={mau} loi={loiMau} onDung={dungMau} onXoa={() => void taiMau()} />}
      {tab === 'lich-su' && <LichSu lichSu={lichSu} loi={loiLichSu} />}
      {tab === 'bai-viet' && <BaiVietZalo />}
    </main>
  );
}

function Soan({ tieuDe, setTieuDe, noiDung, setNoiDung, anh, datAnh, tuMau, boMau, chon, setChon, lamLai, onLuu, onGui }: {
  tieuDe: string;
  setTieuDe: (v: string) => void;
  noiDung: string;
  setNoiDung: (v: string) => void;
  anh: Anh | null;
  datAnh: (a: Anh | null) => void;
  tuMau: Mau | null;
  boMau: () => void;
  chon: Map<string, Khach>;
  setChon: DatChon;
  lamLai: () => void;
  onLuu: () => void;
  onGui: (so: number) => void;
}) {
  const oChonAnh = useRef<HTMLInputElement>(null);
  const [loiAnh, setLoiAnh] = useState('');
  const [xemKenh, setXemKenh] = useState<'ZALO' | 'FACEBOOK' | 'WEB'>('ZALO');
  const [xacNhan, setXacNhan] = useState(false);
  const [dangLuu, setDangLuu] = useState(false);
  const [loi, setLoi] = useState('');

  const chonAnh = (f: File | undefined) => {
    setLoiAnh('');
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setLoiAnh('Chỉ nhận ảnh JPG, PNG hoặc WebP');
    if (f.size > 10 * 1024 * 1024) return setLoiAnh('Ảnh tối đa 10 MB');
    datAnh({ kieu: 'file', file: f, url: URL.createObjectURL(f) });
  };
  const theoKenh = useMemo(() => {
    const dem: Partial<Record<Channel, number>> = {};
    for (const k of chon.values()) dem[k.channel] = (dem[k.channel] ?? 0) + 1;
    return dem;
  }, [chon]);

  // Gửi đi vẫn là một đoạn chữ: dòng đầu là tiêu đề (Zalo hiện in đậm), các dòng sau là nội dung.
  const chu = noiDung.trim() ? `${tieuDe.trim()}\n${noiDung.trim()}` : tieuDe.trim();
  const loiChu = !tieuDe.trim()
    ? 'Nhập tiêu đề quảng cáo'
    : tieuDe.trim().length > TOI_DA_TIEU_DE
      ? `Tiêu đề tối đa ${TOI_DA_TIEU_DE} ký tự`
      : chu.length > TOI_DA_CHU
        ? `Nội dung tối đa ${TOI_DA_CHU} ký tự`
        : '';
  const form = (ids?: string[]) => {
    const f = new FormData();
    f.append('text', chu.trim());
    if (ids) f.append('conversationIds', JSON.stringify(ids));
    if (anh?.kieu === 'file') f.append('image', anh.file);
    if (anh?.kieu === 'mau') f.append('templateImageId', anh.mauId);
    return f;
  };
  const luuMau = async () => {
    setDangLuu(true);
    setLoi('');
    try {
      await postForm('/broadcasts/templates', form());
      onLuu();
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setDangLuu(false);
    }
  };
  const coGi = !!chu || !!anh;
  /** Chưa soạn gì thì khung xem trước hiện ví dụ (mờ hơn, có nhãn "Ví dụ"). */
  const xem = coGi ? { tieuDe: tieuDe.trim(), noiDung: noiDung.trim(), anh: anh?.url ?? null } : { ...VI_DU, anh: null };
  const xemChu = xem.noiDung ? `${xem.tieuDe}\n${xem.noiDung}` : xem.tieuDe;
  const dungViDu = () => { setTieuDe(VI_DU.tieuDe); setNoiDung(VI_DU.noiDung); };
  return (
    <div className="flex min-w-0 flex-col">
      <div className="grid min-w-0 gap-6 px-6 py-5 max-sm:px-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        {/* Nội dung */}
        <section aria-labelledby="noi-dung" className="flex min-w-0 flex-col gap-3">
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
            <h2 id="noi-dung" className="text-base font-semibold">Nội dung</h2>
            {tuMau && (
              <span className="flex items-center gap-1 text-sm text-muted">
                Từ mẫu của {tuMau.createdByName}
                <button type="button" onClick={boMau} className="btn btn-ghost btn-sm">Bỏ</button>
              </span>
            )}
            {!tuMau && !tieuDe && !noiDung && <button type="button" onClick={dungViDu} className="btn btn-soft btn-sm">Dùng nội dung ví dụ</button>}
          </div>
          <div>
            <label htmlFor="bc-tieu-de" className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium">
              Tiêu đề
              <span className={`text-xs font-normal tabular-nums ${tieuDe.length > TOI_DA_TIEU_DE * 0.9 ? 'text-brand-text' : 'text-muted'}`}>{tieuDe.length}/{TOI_DA_TIEU_DE}</span>
            </label>
            <input
              id="bc-tieu-de"
              value={tieuDe}
              onChange={(e) => setTieuDe(e.target.value.replace(/\n/g, ' '))}
              maxLength={TOI_DA_TIEU_DE}
              placeholder={`Ví dụ: ${VI_DU.tieuDe}`}
              className={`${inputClass} !text-[0.9375rem] font-medium`}
            />
            <p className="mt-1 text-xs text-muted">Ngắn gọn, nêu ưu đãi chính. Zalo hiện in đậm ở dòng đầu.</p>
          </div>
          <div>
            <label htmlFor="bc-noi-dung" className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium">
              Nội dung
              <span className={`text-xs font-normal tabular-nums ${chu.length > TOI_DA_CHU * 0.9 ? 'text-brand-text' : 'text-muted'}`}>{chu.length}/{TOI_DA_CHU}</span>
            </label>
            <textarea
              id="bc-noi-dung"
              value={noiDung}
              onChange={(e) => setNoiDung(e.target.value)}
              maxLength={Math.max(0, TOI_DA_CHU - tieuDe.trim().length - 1)}
              placeholder={'Ví dụ:\n' + VI_DU.noiDung}
              className={`${inputClass} min-h-52 resize-y py-3 leading-relaxed lg:min-h-64`}
            />
            <p className="mt-1 text-xs text-muted">Gợi ý: tên tour, thời gian khởi hành, điểm nổi bật, ưu đãi và hạn chót, lời kêu gọi nhắn tin.</p>
          </div>
          <input ref={oChonAnh} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { chonAnh(e.target.files?.[0]); e.target.value = ''; }} />
          {anh ? (
            <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2">
              <img src={anh.url} alt="" className="size-16 rounded-md object-cover" />
              <span className="min-w-0 flex-1 truncate text-sm">{anh.kieu === 'file' ? anh.file.name : anh.name}</span>
              <button type="button" onClick={() => oChonAnh.current?.click()} className="btn btn-ghost btn-sm">Đổi ảnh</button>
              <button type="button" onClick={() => datAnh(null)} aria-label="Bỏ ảnh" className="btn btn-ghost btn-icon btn-sm">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => oChonAnh.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); chonAnh(e.dataTransfer.files?.[0]); }}
              className="flex min-h-16 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-field bg-surface px-3 py-3 text-sm text-muted hover:border-muted hover:text-ink"
            >
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></svg>
              Thêm ảnh: kéo thả hoặc bấm để chọn (JPG, PNG, WebP, tối đa 10 MB)
            </button>
          )}
          <ErrorText>{loiAnh}</ErrorText>
        </section>

        {/* Xem trước */}
        <section aria-labelledby="xem-truoc" className="flex min-w-0 flex-col gap-3">
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
            <h2 id="xem-truoc" className="text-base font-semibold">Xem trước</h2>
            <div role="group" aria-label="Xem trước theo kênh" className="seg">
              {([['ZALO', 'Zalo'], ['FACEBOOK', 'Facebook'], ['WEB', 'Web / App']] as const).map(([k, ten]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={xemKenh === k}
                  onClick={() => setXemKenh(k)}
                  className=""
                >
                  {ten}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-64 flex-col justify-end rounded-xl border border-line bg-page p-4 lg:min-h-80">
            {!coGi && (
              <p className="mb-auto flex items-center gap-2 pb-3 text-xs text-muted">
                <span className="shrink-0 whitespace-nowrap rounded-md border border-alert-line bg-brand-faint px-1.5 py-0.5 font-medium text-brand-text">Ví dụ</span>
                Khách sẽ thấy như thế này. Soạn bên trái để thay bằng nội dung của bạn.
              </p>
            )}
            <div className={coGi ? 'contents' : 'contents [&>*]:opacity-80'}>
              {xemKenh === 'ZALO' && (
                <div className="w-full max-w-[20rem] overflow-hidden rounded-xl border border-line bg-surface">
                  {xem.anh ? (
                    <img src={xem.anh} alt="" className="aspect-[16/9] w-full object-cover" />
                  ) : !coGi ? (
                    <div className="grid aspect-[16/9] w-full place-items-center border-b border-line bg-fill text-xs text-muted">Ảnh banner (không bắt buộc)</div>
                  ) : null}
                  <div className="flex flex-col gap-1.5 p-3">
                    {xem.tieuDe && <p className="break-words text-[0.9375rem] font-semibold leading-snug">{xem.tieuDe}</p>}
                    {xem.noiDung && <p className="whitespace-pre-line break-words text-sm text-body">{xem.noiDung}</p>}
                  </div>
                </div>
              )}
              {xemKenh === 'FACEBOOK' && (
                <div className="flex max-w-[85%] flex-col items-start gap-1">
                  {xem.anh && <img src={xem.anh} alt="" className="max-h-56 rounded-2xl object-cover" />}
                  {xemChu && <p className="whitespace-pre-line break-words rounded-2xl bg-fill px-3 py-2 text-sm">{xemChu}</p>}
                </div>
              )}
              {xemKenh === 'WEB' && (
                <div className="ml-auto max-w-[85%] overflow-hidden rounded-[14px_14px_4px_14px] bg-brand-button text-sm text-white">
                  {xem.anh && <img src={xem.anh} alt="" className="max-h-56 w-full object-cover" />}
                  {xemChu && <p className="whitespace-pre-line break-words px-3 py-2">{xemChu}</p>}
                </div>
              )}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted">
            {xemKenh === 'ZALO' && 'Zalo gửi bằng tin truyền thông: dòng đầu là tiêu đề, trừ vào hạn mức tin của gói OA. Khách chưa quan tâm OA sẽ báo lỗi riêng.'}
            {xemKenh === 'FACEBOOK' && 'Facebook chỉ gửi được cho khách nhắn trong 24 giờ gần đây; khách quá hạn không chọn được.'}
            {xemKenh === 'WEB' && 'Web / App: tin hiện trong khung chat của khách như tin nhân viên.'}
          </p>
        </section>
      </div>

      <ChonKhach chon={chon} setChon={setChon} />

      {/* Thanh thao tác: chưa chọn khách thì lưu mẫu, có khách thì gửi. */}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-line bg-surface px-6 py-3 max-sm:px-4">
        <div className="min-w-0 flex-1 basis-52 text-sm">
          {chon.size ? (
            <>
              <span>Gửi cho <strong>{chon.size} khách</strong></span>
              <span className="text-muted"> · {(Object.entries(theoKenh) as [Channel, number][]).map(([k, so]) => `${CHANNEL[k].short} ${so}`).join(', ')}</span>
            </>
          ) : (
            <span className="text-muted">Chưa chọn khách nào. Bấm Lưu mẫu để giữ lại nội dung cho lần sau.</span>
          )}
          {loi && <ErrorText>{loi}</ErrorText>}
        </div>
        <div className="flex gap-2 max-sm:w-full [&>button]:max-sm:flex-1">
          <button type="button" disabled={!coGi && !chon.size} onClick={lamLai} className={secondaryClass}>Làm lại</button>
          {chon.size ? (
            <button type="button" disabled={!!loiChu} title={loiChu || undefined} onClick={() => setXacNhan(true)} className={primaryClass}>Gửi cho {chon.size} khách</button>
          ) : (
            <button type="button" disabled={!!loiChu || dangLuu} title={loiChu || undefined} onClick={() => void luuMau()} className={primaryClass}>{dangLuu ? 'Đang lưu...' : 'Lưu mẫu'}</button>
          )}
        </div>
      </div>

      {xacNhan && (
        <XacNhanGui
          form={() => form([...chon.keys()])}
          so={chon.size}
          coAnh={!!anh}
          theoKenh={theoKenh}
          onClose={() => setXacNhan(false)}
          onXong={(so) => { setXacNhan(false); onGui(so); }}
        />
      )}
    </div>
  );
}

function ChonKhach({ chon, setChon }: { chon: Map<string, Khach>; setChon: DatChon }) {
  const [kenh, setKenh] = useState<Channel | ''>('');
  const [go, setGo] = useState('');
  const [tim, setTim] = useState('');
  useEffect(() => {
    const h = setTimeout(() => setTim(go.trim()), 300);
    return () => clearTimeout(h);
  }, [go]);
  const qs = new URLSearchParams({ ...(kenh ? { channel: kenh } : {}), ...(tim ? { search: tim } : {}) }).toString();
  const { data: trang, error, isLoading, isValidating, size, setSize } = useSWRInfinite<TrangKhach>(
    (i, truocDo: TrangKhach | null) => (truocDo && !truocDo.hasMore ? null : `/broadcasts/recipients?${qs ? `${qs}&` : ''}skip=${i * MOI_LAN}&take=${MOI_LAN}`),
    fetcher,
    { revalidateFirstPage: false },
  );
  const ds = trang?.flatMap((t) => t.items);
  const tong = trang?.[0];
  const conNua = !!trang?.[trang.length - 1]?.hasMore;
  const dangTaiThem = isValidating && !!trang && size > trang.length;

  // Ô cuối danh sách: lọt vào khung nhìn thì tải trang tiếp theo.
  const khung = useRef<HTMLUListElement>(null);
  const cuoi = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const el = cuoi.current;
    if (!el || !conNua) return;
    const ob = new IntersectionObserver((v) => { if (v[0]?.isIntersecting && !isValidating) void setSize((n) => n + 1); }, { root: khung.current, rootMargin: '120px' });
    ob.observe(el);
    return () => ob.disconnect();
  }, [conNua, isValidating, setSize, trang?.length]);

  // "Chọn tất cả" chọn mọi khách gửi được theo bộ lọc (kể cả chưa tải tới), tối đa 500. Nhớ danh sách đã chọn để bỏ chọn đúng nhóm đó.
  const [tatCa, setTatCa] = useState<{ qs: string; ids: string[] } | null>(null);
  const [dangChonHet, setDangChonHet] = useState(false);
  const [loiChon, setLoiChon] = useState('');
  const tatCaDangHien = !!tatCa && tatCa.qs === qs && tatCa.ids.every((id) => chon.has(id));
  const doiTatCa = async () => {
    setLoiChon('');
    if (tatCaDangHien) {
      setChon((c) => { const m = new Map(c); tatCa.ids.forEach((id) => m.delete(id)); return m; });
      setTatCa(null);
      return;
    }
    setDangChonHet(true);
    try {
      const r = await api<TrangKhach>(`/broadcasts/recipients?${qs ? `${qs}&` : ''}sendable=1&skip=0&take=${TOI_DA_KHACH}`);
      setChon((c) => {
        const m = new Map(c);
        for (const k of r.items) { if (m.size >= TOI_DA_KHACH) break; m.set(k.id, k); }
        return m;
      });
      setTatCa({ qs, ids: r.items.map((k) => k.id) });
    } catch (e) {
      setLoiChon(loiCua(e));
    } finally {
      setDangChonHet(false);
    }
  };
  const doiMot = (k: Khach) =>
    setChon((c) => {
      const m = new Map(c);
      if (m.has(k.id)) m.delete(k.id);
      else if (m.size < TOI_DA_KHACH) m.set(k.id, k);
      return m;
    });

  return (
    <section aria-labelledby="chon-khach" className="mx-6 mb-6 min-w-0 rounded-xl border border-line bg-surface max-sm:mx-4">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <div className="mr-auto min-w-0">
          <h2 id="chon-khach" className="text-base font-semibold">Gửi cho khách</h2>
          <p className="text-sm text-muted">Không bắt buộc. Tick khách để gửi, tối đa {TOI_DA_KHACH} khách mỗi lần.</p>
        </div>
        <label className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-field bg-surface px-3 sm:w-72">
          <IconTim />
          <input value={go} onChange={(e) => setGo(e.target.value)} placeholder="Tìm tên hoặc số điện thoại" aria-label="Tìm khách" className="min-w-0 flex-1 bg-transparent text-sm" />
        </label>
        <div role="group" aria-label="Lọc theo nền tảng" className="seg overflow-x-auto max-sm:w-full">
          {(['', ...CHANNEL_LIST] as (Channel | '')[]).map((k) => (
            <button
              key={k || 'all'}
              type="button"
              aria-pressed={kenh === k}
              onClick={() => setKenh(k)}
              className="flex-auto"
            >
              {k ? CHANNEL[k].short : 'Tất cả'}
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-h-12 items-center gap-3 border-b border-line px-4">
        <input id="chon-tat-ca" type="checkbox" checked={tatCaDangHien} disabled={!tong?.sendable || dangChonHet} onChange={() => void doiTatCa()} className="size-[18px] accent-[var(--color-brand-button)]" />
        <label htmlFor="chon-tat-ca" className="flex-1 text-sm">
          {dangChonHet ? 'Đang chọn...' : `Chọn tất cả${tong ? ` (${Math.min(tong.sendable, TOI_DA_KHACH).toLocaleString('vi-VN')}${tong.sendable > TOI_DA_KHACH ? ` đầu tiên / ${tong.sendable.toLocaleString('vi-VN')}` : ''})` : ''}`}
          {loiChon && <span className="ml-2 text-brand-text">{loiChon}</span>}
        </label>
        <span className="text-sm text-muted">Đã chọn <strong className="text-ink">{chon.size}</strong></span>
        {chon.size > 0 && <button type="button" onClick={() => { setChon(new Map()); setTatCa(null); }} className="btn btn-ghost btn-sm">Bỏ chọn</button>}
      </div>
      <ul ref={khung} className="grid max-h-[26rem] overflow-y-auto md:grid-cols-2 2xl:grid-cols-3" aria-label="Danh sách khách">
        {isLoading && <li role="status" className="col-span-full p-6 text-center text-sm text-muted">Đang tải danh sách khách...</li>}
        {error && <li role="alert" className="col-span-full p-6 text-center text-sm text-brand-text">Không tải được danh sách khách.</li>}
        {ds?.length === 0 && <li className="col-span-full p-8 text-center text-sm text-muted">Không có khách nào khớp bộ lọc.</li>}
        {ds?.map((k) => {
          const da = chon.has(k.id);
          const khoa = !!k.blockedReason;
          return (
            <li key={k.id} className="min-w-0 border-b border-line-soft">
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
        {conNua && (
          <li ref={cuoi} className="col-span-full flex min-h-14 items-center justify-center p-2">
            {dangTaiThem ? (
              <span role="status" className="text-sm text-muted">Đang tải thêm khách...</span>
            ) : (
              <button type="button" onClick={() => void setSize(size + 1)} className="btn btn-ghost btn-sm">Tải thêm khách</button>
            )}
          </li>
        )}
        {!!ds?.length && !conNua && tong && tong.total > MOI_LAN && <li className="col-span-full p-3 text-center text-xs text-muted">Đã hiện hết {tong.total.toLocaleString('vi-VN')} khách.</li>}
      </ul>
      {tong && <p className="border-t border-line px-4 py-2 text-xs text-muted">Đang hiện {ds?.length ?? 0} / {tong.total.toLocaleString('vi-VN')} khách. Kéo xuống cuối danh sách để tải thêm.</p>}
    </section>
  );
}

function DanhSachMau({ mau, loi, onDung, onXoa }: { mau?: Mau[]; loi?: unknown; onDung: (m: Mau) => void; onXoa: () => void }) {
  const [tim, setTim] = useState('');
  const [hoiXoa, setHoiXoa] = useState<Mau | null>(null);
  const [dangXoa, setDangXoa] = useState(false);
  const [loiXoa, setLoiXoa] = useState('');
  const t = tim.trim().toLowerCase();
  const ds = mau?.filter((m) => !t || m.text.toLowerCase().includes(t) || m.createdByName.toLowerCase().includes(t));
  const xoa = async () => {
    if (!hoiXoa) return;
    setDangXoa(true);
    setLoiXoa('');
    try {
      await del(`/broadcasts/templates/${hoiXoa.id}`);
      setHoiXoa(null);
      onXoa();
    } catch (e) {
      setLoiXoa(loiCua(e));
    } finally {
      setDangXoa(false);
    }
  };
  return (
    <section aria-label="Mẫu đã lưu" className="flex flex-col gap-4 px-6 py-5 max-sm:px-4">
      <label className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-field bg-surface px-3 sm:max-w-sm">
        <IconTim />
        <input value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm theo nội dung hoặc người tạo" aria-label="Tìm mẫu" className="min-w-0 flex-1 bg-transparent text-sm" />
      </label>
      {!!loi && <p role="alert" className="text-sm text-brand-text">Không tải được danh sách mẫu.</p>}
      {!loi && !mau && <p role="status" className="py-8 text-center text-sm text-muted">Đang tải...</p>}
      {mau?.length === 0 && (
        <p className="rounded-xl border border-dashed border-field px-4 py-12 text-center text-sm text-muted">Chưa có mẫu nào. Soạn nội dung rồi bấm Lưu mẫu, hoặc gửi một lần là nội dung tự được lưu.</p>
      )}
      {!!mau?.length && ds?.length === 0 && <p className="py-8 text-center text-sm text-muted">Không có mẫu nào khớp.</p>}
      {!!ds?.length && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {ds.map((m) => {
            const { tieuDe, noiDung } = tach(m.text);
            return (
              <li key={m.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
                {m.image && <img src={linkTep(m.image.url)} alt="" loading="lazy" className="aspect-[16/9] w-full border-b border-line object-cover" />}
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <p className="line-clamp-2 break-words font-semibold">{tieuDe}</p>
                  {noiDung && <p className="line-clamp-3 whitespace-pre-line break-words text-sm text-body">{noiDung}</p>}
                  <p className="mt-auto pt-1 text-xs text-muted">
                    {m.createdByName} · {truoc(m.updatedAt)}
                    {m.useCount ? ` · đã gửi ${m.useCount} lần` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 border-t border-line px-4 py-3">
                  <button type="button" onClick={() => onDung(m)} className="btn btn-primary btn-sm flex-1">Dùng mẫu này</button>
                  {m.canDelete && <button type="button" onClick={() => setHoiXoa(m)} className="btn btn-danger btn-sm">Xoá</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {hoiXoa && (
        <Dialog title="Xoá mẫu quảng cáo" onClose={() => setHoiXoa(null)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm">
              Xoá mẫu "<strong>{tach(hoiXoa.text).tieuDe}</strong>"? Cả nhóm sẽ không thấy mẫu này nữa. Các lần đã gửi vẫn giữ nguyên.
            </p>
            <ErrorText>{loiXoa}</ErrorText>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setHoiXoa(null)} className={secondaryClass}>Huỷ</button>
              <button type="button" disabled={dangXoa} onClick={() => void xoa()} className="btn btn-danger">{dangXoa ? 'Đang xoá...' : 'Xoá mẫu'}</button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function LichSu({ lichSu, loi }: { lichSu?: LanGui[]; loi?: unknown }) {
  const [trangThai, setTrangThai] = useState('ALL');
  const [xem, setXem] = useState<string | null>(null);
  const danhSach = lichSu?.filter((b) => trangThai === 'ALL' || b.status === trangThai);
  return (
    <div className="flex flex-col gap-4 px-6 py-5 max-sm:px-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([
          ['Lần gửi gần đây', lichSu?.length],
          ['Tin gửi thành công', lichSu?.reduce((n, b) => n + b.sent, 0)],
          ['Tin gửi lỗi', lichSu?.reduce((n, b) => n + b.failed, 0)],
          ['Khách quan tâm', lichSu?.reduce((n, b) => n + b.interested, 0)],
        ] as const).map(([ten, so]) => (
          <div key={ten} className="rounded-lg border border-line bg-surface px-5 py-4">
            <p className="text-sm text-muted">{ten}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{so?.toLocaleString('vi-VN') ?? '—'}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Khách quan tâm: khách nhắn lại trong 3 ngày sau khi nhận quảng cáo. Zalo và Facebook không báo khách đã đọc hay bấm vào tin, nên đây là cách đo chắc chắn nhất.</p>
      <section aria-label="Lần gửi gần đây" className="min-w-0 rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
          {([['ALL', 'Tất cả'], ['RUNNING', 'Đang gửi'], ['DONE', 'Hoàn tất']] as const).map(([id, ten]) => (
            <button key={id} type="button" aria-pressed={trangThai === id} onClick={() => setTrangThai(id)} className="chip">
              {ten}
            </button>
          ))}
        </div>
        {!!loi && <p role="alert" className="p-4 text-brand-text">Không tải được lịch sử gửi.</p>}
        {!loi && !lichSu && <p role="status" className="p-6 text-center text-sm text-muted">Đang tải...</p>}
        {danhSach?.length === 0 && <p className="p-8 text-center text-sm text-muted">Chưa có lần gửi nào trong danh sách này.</p>}
        {!!danhSach?.length && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-4 py-2.5 font-medium">Thời gian</th>
                  <th className="px-4 py-2.5 font-medium">Người gửi</th>
                  <th className="px-4 py-2.5 font-medium">Nội dung</th>
                  <th className="px-4 py-2.5 text-right font-medium">Số khách</th>
                  <th className="px-4 py-2.5 font-medium">Kết quả</th>
                  <th className="px-4 py-2.5 text-right font-medium">Khách quan tâm</th>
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
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                      {b.sent ? (
                        <>
                          <strong className="font-semibold">{b.interested}</strong>
                          <span className="text-muted"> khách{b.interestRate != null ? ` · ${b.interestRate}%` : ''}</span>
                        </>
                      ) : (
                        <span className="text-muted">—</span>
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
      {xem && <ChiTietDialog id={xem} onClose={() => setXem(null)} />}
    </div>
  );
}

function XacNhanGui({ form, so, coAnh, theoKenh, onClose, onXong }: {
  form: () => FormData;
  so: number;
  coAnh: boolean;
  theoKenh: Partial<Record<Channel, number>>;
  onClose: () => void;
  onXong: (so: number) => void;
}) {
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const gui = async () => {
    setDang(true);
    setLoi('');
    try {
      const r = await postForm<{ total: number }>('/broadcasts', form());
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
          Gửi nội dung này cho <strong>{so} khách</strong>
          {coAnh ? ' kèm 1 ảnh' : ''}? Tin đã gửi không thu hồi được trên Zalo và Facebook. Nội dung sẽ tự lưu vào Mẫu đã lưu.
        </p>
        <ul className="flex flex-wrap gap-1.5">
          {(Object.entries(theoKenh) as [Channel, number][]).map(([k, n]) => (
            <li key={k} className={`rounded-md px-2 py-0.5 text-xs font-semibold ${CHANNEL[k].className}`}>{CHANNEL[k].short}: {n}</li>
          ))}
        </ul>
        <ErrorText>{loi}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryClass}>Huỷ</button>
          <button type="button" disabled={dang} onClick={() => void gui()} className={primaryClass}>{dang ? 'Đang gửi...' : `Gửi cho ${so} khách`}</button>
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
          {data.sent > 0 && (
            <p className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <strong>{data.interested}</strong> khách quan tâm{data.interestRate != null ? ` (${data.interestRate}%)` : ''}
              <span className="text-muted">: nhắn lại trong {data.interestDays} ngày sau khi nhận.</span>
            </p>
          )}
          <ul className="max-h-[50vh] divide-y divide-line-soft overflow-y-auto rounded-lg border border-line">
            {data.recipients.map((r) => (
              <li key={r.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <Link to={`/inbox?c=${r.conversationId}`} className="font-medium hover:underline">{r.customerName}</Link>
                  {r.error && <span className="block text-xs text-brand-text">{r.error}</span>}
                  {r.repliedAt && (
                    <span className="block text-xs text-green-ink">
                      Nhắn lại {luc(r.repliedAt)}{r.replyText ? `: "${r.replyText}"` : ''}
                    </span>
                  )}
                </span>
                <span className={`shrink-0 rounded-md px-1.5 py-px text-[0.6875rem] font-semibold ${CHANNEL[r.channel].className}`}>{CHANNEL[r.channel].short}</span>
                <span className={`w-20 shrink-0 text-right text-xs ${r.repliedAt ? 'font-medium text-green-ink' : r.status === 'SENT' ? 'text-green-ink' : r.status === 'FAILED' ? 'text-brand-text' : 'text-muted'}`}>
                  {r.repliedAt ? 'Quan tâm' : r.status === 'SENT' ? 'Đã gửi' : r.status === 'FAILED' ? 'Lỗi' : 'Đang chờ'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
