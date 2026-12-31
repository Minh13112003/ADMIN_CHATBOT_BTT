import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import useSWR, { mutate as globalMutate } from 'swr';
import { ApiError, del, fetcher, linkTep, loiCua, patch, post, postForm } from '@/lib/api';
import type { Sticker } from '../StickerLibrary';
import { rememberSticker, StickerPicker } from './StickerPicker';
import { CHANNEL, dinhDangSo, LY_DO_TAT_BAO, STATUS, trieu } from '@/lib/labels';
import { useRealtime } from '@/lib/realtime';
import type { Channel, Conversation, Deal, Me, Message, MessageHit, Person, ReactionKey, Template, TourTag } from '@/lib/types';
import { TagTourDialog, xemTinTrongChat } from './TourTags';
import { insertAtCursor, prepareQuickReply } from '@/lib/quick-reply';
import { AnhKhach, chipClass, Dialog, ErrorText, Field, inputClass, primaryClass, secondaryClass, Switch } from '../ui';
import { InfoPanel } from './InfoPanel';
import { CloseDealDialog } from './CloseDealDialog';
import { dungLuong, MessageBubble, type ThaoTacTin } from './MessageBubble';
import { QuickReplyPicker } from './QuickReplyPicker';
import { SoDienThoaiDialog } from './SoDienThoai';
import { VeMayBayDialog } from './VeMayBay';
import { TimBaiVietDialog } from '../BaiVietZalo';
import { TourFileLibrary, type TourFile } from '../TourFileLibrary';
import { Icon } from '../icons';

export function ChatPane({ id, onBack }: { id: string; onBack: () => void }) {
  const convKey = `/conversations/${id}`;
  const { data: conv, error, mutate } = useSWR<Conversation>(convKey, fetcher, { refreshInterval: 30_000 });
  const { data: deals } = useSWR<Deal[]>(conv ? `/customers/${conv.customer.id}/deals` : null, fetcher);
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 1440);
  const [xacNhan, setXacNhan] = useState<Deal | null>(null);
  const [closeNew, setCloseNew] = useState(false);
  const [chatMenu, setChatMenu] = useState(false);
  const [headerHandover, setHeaderHandover] = useState(false);
  const [xoaHoiThoai, setXoaHoiThoai] = useState(false);
  const [capSdt, setCapSdt] = useState(false);
  const [taiKhoanApp, setTaiKhoanApp] = useState(false);
  const [dongBoZalo, setDongBoZalo] = useState(false);
  const [timBai, setTimBai] = useState(false);
  const [veMayBay, setVeMayBay] = useState(false);
  // Link bài viết Zalo vừa chọn, chuyển xuống ô soạn tin (n tăng mỗi lần để chọn lại cùng link vẫn chèn).
  const [chenLink, setChenLink] = useState<{ link: string; n: number } | null>(null);
  // Thông báo sau khi đồng bộ tin cũ Zalo xong (hộp tự đóng, báo ở góc dưới vài giây).
  const [baoDongBo, setBaoDongBo] = useState<string | null>(null);
  useEffect(() => {
    if (!baoDongBo) return;
    const h = setTimeout(() => setBaoDongBo(null), 6000);
    return () => clearTimeout(h);
  }, [baoDongBo]);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [ghimTin, setGhimTin] = useState<Message | null>(null);
  const [timTin, setTimTin] = useState(false);
  const [tatBao, setTatBao] = useState(false);
  const { data: tags, mutate: mutateTags } = useSWR<TourTag[]>(`/conversations/${id}/tour-tags`, fetcher);
  const { clearPing } = useRealtime();
  const daDoc = useRef(false);
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  // Digital chỉ được xem: không có khung soạn tin, không đánh dấu đã đọc.
  const chiXem = me?.role === 'DIGITAL';
  const [sp] = useSearchParams();
  const focusId = sp.get('m');

  useEffect(() => {
    if (conv && me && !chiXem && conv.status === 'UNREAD' && !daDoc.current) {
      daDoc.current = true;
      void post<Conversation>(`/conversations/${id}/read`).then((c) => mutate(c, { revalidate: false }));
    }
  }, [conv, id, mutate]);

  useEffect(() => clearPing(id), [clearPing, id]);
  useEffect(() => {
    setReplyTo(null);
    setTimTin(false);
    setTatBao(false);
    setVeMayBay(false);
  }, [id]);

  if (error) return <p className="m-auto p-6 text-sm text-brand-text">Không tải được hội thoại này.</p>;
  if (!conv) return <p className="m-auto p-6 text-sm text-muted">Đang tải...</p>;

  const refresh = (c: Conversation) => mutate(c, { revalidate: false });
  const donChoTatCa = deals?.filter((d) => d.status === 'PENDING' && d.conversationId === id) ?? [];
  const donCho = donChoTatCa[0];
  const choNhanVien = conv.status === 'CONTACT' && conv.mode === 'BOT';

  return (
    <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <section aria-label="Nội dung hội thoại" className="flex min-h-0 min-w-0 flex-1 flex-col bg-page">
        <div className="flex min-h-16 items-center gap-2 border-b border-line bg-surface px-3 py-2 sm:px-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại danh sách"
            className="btn btn-ghost btn-icon lg:hidden"
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <AnhKhach ten={conv.customer.name} anh={conv.customer.avatarUrl} className="hidden size-10 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand-text sm:grid" />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-base font-semibold" title={conv.customer.name}>{conv.customer.name}</span>
              {/* Cột thông tin khách đang mở đã có ô trạng thái: ẩn nhãn ở đây để tên khách không bị che khi khung chat hẹp. */}
              {!panelOpen && <span className={`hidden shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold lg:inline ${STATUS[conv.status].className}`}>{STATUS[conv.status].label}</span>}
            </div>
            <div className="truncate text-[0.8125rem] text-muted">{dinhDangSo(conv.customer.phone)} · {CHANNEL[conv.channel].label}</div>
          </div>
          {!chiXem && (
            <button type="button" onClick={() => setTimTin(!timTin)} aria-label="Tìm tin nhắn trong hội thoại" aria-pressed={timTin} title="Tìm tin nhắn" className={`btn btn-secondary btn-icon size-10 shrink-0 ${timTin ? 'is-on' : ''}`}>
              <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            </button>
          )}
          <button type="button" className="btn btn-primary hidden sm:inline-flex" onClick={() => setCloseNew(true)}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
            Chốt tour
          </button>
          <div className="relative"><button type="button" aria-label="Thêm thao tác hội thoại" aria-expanded={chatMenu} onClick={() => setChatMenu(!chatMenu)} className="btn btn-secondary btn-icon size-10 text-lg leading-none">⋯</button>{chatMenu && <div className="absolute right-0 top-12 z-20 w-56 rounded-lg border border-line bg-surface p-1 shadow-lg"><button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { setPanelOpen(true); setChatMenu(false); }}>Xem hồ sơ khách</button><button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { setHeaderHandover(true); setChatMenu(false); }}>Chuyển cho đồng nghiệp</button>{conv.role === 'OWNER' && <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { void post<Conversation>(`/conversations/${id}/give-back`).then(refresh); setChatMenu(false); }}>Trả lại cho bot</button>}<button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill sm:hidden" onClick={() => { setCloseNew(true); setChatMenu(false); }}>Chốt tour</button>{me?.role === 'ADMIN' && conv.channel === 'ZALO' && <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { setDongBoZalo(true); setChatMenu(false); }}>Đồng bộ tin cũ từ Zalo</button>}{!chiXem && conv.status === 'CONTACT' && <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { setTatBao(true); setChatMenu(false); }}>Tắt báo cần nhân viên</button>}{!chiXem && <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { setVeMayBay(true); setChatMenu(false); }}>Vé máy bay của khách</button>}{!chiXem && <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { setTimBai(true); setChatMenu(false); }}>Tìm bài viết Zalo</button>}{!chiXem && <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { setCapSdt(true); setChatMenu(false); }}>{conv.customer.phone ? 'Sửa số điện thoại khách' : 'Cập nhật số điện thoại khách'}</button>}{!chiXem && <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-fill" onClick={() => { setTaiKhoanApp(true); setChatMenu(false); }}>Tài khoản app của khách</button>}{me?.role === 'ADMIN' && <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm font-semibold text-brand-text hover:bg-brand-soft" onClick={() => { setXoaHoiThoai(true); setChatMenu(false); }}>Xoá hội thoại</button>}</div>}</div>
          <button
            type="button"
            onClick={() => setPanelOpen(!panelOpen)}
            aria-label={panelOpen ? 'Đóng thông tin khách' : 'Mở thông tin khách'}
            aria-expanded={panelOpen}
            aria-controls="thong-tin-khach"
            className={`btn btn-secondary btn-icon hidden sm:inline-flex ${panelOpen ? 'is-on' : ''}`}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 6h16" />
              <path d="M4 12h16" />
              <path d="M4 18h16" />
            </svg>
          </button>
        </div>

        {conv.channel === 'ZALO' && <KhungZalo lan={conv.lastCustomerMessageAt ?? null} />}
        {conv.channel === 'FACEBOOK' && <KhungZalo fb lan={conv.lastCustomerMessageAt ?? null} />}
        {(choNhanVien || donCho) && <div className="flex min-h-12 items-center gap-2 border-b border-amber-line bg-auto-soft px-3 py-1.5 text-sm text-amber-ink"><strong className="shrink-0">Cần làm:</strong><span className="min-w-0 flex-1 truncate">{donCho ? `Gọi khách xác nhận đơn ${donCho.tourName} (${trieu(donCho.amount)})` : conv.assignee ? `Khách chờ nhân viên ${conv.assignee.fullName}` : 'Khách đang chờ nhân viên'}</span>{conv.customer.phone && <a className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border px-3 text-[0.8125rem] font-semibold border-field bg-surface" href={`tel:${conv.customer.phone}`}>Gọi khách</a>}{!donCho && !chiXem && <button type="button" className="btn btn-secondary min-h-11 shrink-0" title="Tắt báo cần nhân viên, chọn lý do" onClick={() => setTatBao(true)}>Tắt báo</button>}{donCho && <button type="button" className="btn btn-primary" onClick={() => setXacNhan(donCho)}>Xác nhận đơn</button>}</div>}

        {timTin && <TimTinTrongChat id={id} onClose={() => setTimTin(false)} />}
        <MessageList id={id} kenh={conv.channel} seenAt={conv.customerSeenAt} onReply={setReplyTo} onPin={chiXem ? undefined : setGhimTin} focusId={focusId} meId={chiXem ? undefined : me?.id} />
        {chiXem ? <p className="border-t border-line bg-fill px-4 py-3 text-center text-sm text-muted">Bạn chỉ được xem hội thoại này.</p> : <Composer conv={conv} onChange={refresh} replyTo={replyTo} clearReply={() => setReplyTo(null)} chenLink={chenLink} />}
      </section>
      {panelOpen && <InfoPanel conv={conv} deals={deals} onChange={refresh} onClose={() => setPanelOpen(false)} />}
      {xacNhan && <CloseDealDialog conv={conv} deal={xacNhan} pending={donChoTatCa} onClose={() => setXacNhan(null)} onDone={refresh} />}
      {closeNew && <CloseDealDialog conv={conv} deal={null} pending={donChoTatCa} onClose={() => setCloseNew(false)} onDone={refresh} />}
      {timBai && <TimBaiVietDialog khach={{ id: conv.id, ten: conv.customer.name, kenh: conv.channel }} onClose={() => setTimBai(false)} onChen={(link) => { setChenLink((p) => ({ link, n: (p?.n ?? 0) + 1 })); setTimBai(false); }} />}
      {dongBoZalo && <DongBoZaloDialog id={id} onClose={() => setDongBoZalo(false)} onDone={(chu) => { setDongBoZalo(false); setBaoDongBo(chu); }} />}
      {baoDongBo && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 flex w-max max-w-[calc(100vw-32px)] -translate-x-1/2 items-start gap-3 rounded-xl border border-green-soft bg-surface px-4 py-3 text-sm text-ink shadow-xl max-md:bottom-20">
          <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-on text-white">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4.5 4.5L19 7" /></svg>
          </span>
          <span><strong className="block font-semibold">Đã đồng bộ tin cũ từ Zalo</strong>{baoDongBo}</span>
          <button type="button" onClick={() => setBaoDongBo(null)} aria-label="Đóng thông báo" className="btn btn-ghost btn-icon btn-sm -my-1 -mr-2 shrink-0">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M6 18 18 6" /></svg>
          </button>
        </div>
      )}
      {capSdt && <SoDienThoaiDialog conv={conv} onClose={() => setCapSdt(false)} />}
      {taiKhoanApp && <TaiKhoanAppDialog id={id} onClose={() => setTaiKhoanApp(false)} onNeedPhone={() => { setTaiKhoanApp(false); setCapSdt(true); }} />}
      {xoaHoiThoai && <XoaHoiThoaiDialog id={id} ten={conv.customer.name} onClose={() => setXoaHoiThoai(false)} onXong={() => { setXoaHoiThoai(false); onBack(); void globalMutate((k) => typeof k === 'string' && (k.startsWith('/conversations') || k.startsWith('/customers') || k.startsWith('/stats')), undefined, { revalidate: true }); }} />}
      {veMayBay && <VeMayBayDialog conv={conv} onClose={() => setVeMayBay(false)} />}
      {tatBao && <TatBaoDialog conv={conv} onClose={() => setTatBao(false)} onDone={refresh} />}
      {headerHandover && <HandoverDialog conv={conv} onClose={() => setHeaderHandover(false)} onDone={refresh} />}
      {ghimTin && <TagTourDialog conv={conv} tags={tags ?? []} ghimSan={ghimTin} onClose={() => setGhimTin(null)} onDone={() => void mutateTags()} />}
    </div>
  );
}

/**
 * Khung nhắn của kênh: Zalo cho tin tư vấn miễn phí trong 48 giờ, Messenger cho trả lời trong 24 giờ, tính từ lần cuối khách nhắn.
 * Hết khung thì API không gửi được, phải chờ khách nhắn lại. Tự cập nhật mỗi phút.
 */
function KhungZalo({ lan, fb = false }: { lan: string | null; fb?: boolean }) {
  const [bay, setBay] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setBay(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  if (!lan) return null;
  const KHUNG = (fb ? 24 : 48) * 3600_000;
  const con = KHUNG - (bay - new Date(lan).getTime());
  const gio = Math.max(0, Math.floor(con / 3600_000));
  const phut = Math.max(0, Math.floor((con % 3600_000) / 60_000));
  const het = con <= 0;
  const sap = !het && con < 6 * 3600_000;
  const mau = het ? 'border-alert-line bg-brand-faint text-alert-ink' : sap ? 'border-amber-line bg-auto-soft text-amber-ink' : 'border-line bg-blue-soft/40 text-blue-ink';
  return (
    <div role="status" className={`flex min-h-10 items-center gap-3 border-b px-3 py-1.5 text-[0.8125rem] sm:px-4 ${mau}`}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      <span className="min-w-0 flex-1 truncate">
        {het ? (
          fb ? <><strong>Hết khung 24 giờ của Messenger.</strong> Khách cần nhắn lại trước, hoặc trả lời trên Meta Business Suite.</> : <><strong>Hết khung nhắn miễn phí của Zalo.</strong> Khách cần nhắn lại trước, hoặc trả lời trên Trang quản lý Zalo OA.</>
        ) : fb ? (
          <>Còn <strong>{gio > 0 ? `${gio} giờ` : `${phut} phút`}</strong> để trả lời (khung 24 giờ của Messenger, tính từ tin cuối của khách)</>
        ) : (
          <>Còn <strong>{gio > 0 ? `${gio} giờ` : `${phut} phút`}</strong> để nhắn miễn phí (khung 48 giờ của Zalo, tính từ tin cuối của khách)</>
        )}
      </span>
      {!het && (
        <span aria-hidden="true" className="hidden h-1.5 w-28 shrink-0 overflow-hidden rounded-full bg-surface sm:block">
          <span className={`block h-full rounded-full ${sap ? 'bg-amber-ink' : 'bg-blue-ink'}`} style={{ width: `${Math.max(3, (con / KHUNG) * 100)}%` }} />
        </span>
      )}
    </div>
  );
}

/** Dòng tìm tin trong hội thoại đang mở: tìm cả tin cũ chưa tải (qua backend), mũi tên lên/xuống nhảy giữa các kết quả. */
function TimTinTrongChat({ id, onClose }: { id: string; onClose: () => void }) {
  const [go, setGo] = useState('');
  const [q, setQ] = useState('');
  const [viTri, setViTri] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setQ(go.trim()), 300);
    return () => clearTimeout(t);
  }, [go]);
  const { data, error, isLoading } = useSWR<MessageHit[]>(q.length >= 2 ? `/messages/search?q=${encodeURIComponent(q)}&conversationId=${id}` : null, fetcher);
  // API trả mới nhất trước; kết quả 1 là tin mới nhất, mũi tên lên đi về tin cũ hơn.
  const kq = data ?? [];
  useEffect(() => setViTri(0), [q]);
  useEffect(() => {
    const m = data?.[viTri];
    // Chỉ tin đang xem được bôi vàng; sang kết quả khác hoặc đóng tìm kiếm thì hết bôi.
    window.dispatchEvent(new CustomEvent('btt:tim-chat', { detail: m ? { id: m.id, q } : null }));
    if (m) xemTinTrongChat(m.id);
  }, [data, viTri, q]);
  useEffect(() => () => { window.dispatchEvent(new CustomEvent('btt:tim-chat', { detail: null })); }, []);
  const dem = q.length < 2 ? 'Gõ từ 2 ký tự' : isLoading ? 'Đang tìm...' : error ? 'Lỗi tìm kiếm' : kq.length ? `${viTri + 1} / ${kq.length}` : '0 kết quả';
  return (
    <div role="search" className="flex items-center gap-1 border-b focus-within:shadow-[inset_0_0_0_2px_var(--color-brand)] border-line bg-surface px-3 py-1.5 sm:px-4">
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input
        autoFocus
        value={go}
        onChange={(e) => setGo(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'Enter' && kq.length) setViTri((v) => (e.shiftKey ? (v - 1 + kq.length) % kq.length : (v + 1) % kq.length));
        }}
        placeholder="Tìm tin nhắn trong hội thoại này (không cần dấu)"
        aria-label="Tìm tin nhắn trong hội thoại này"
        className="min-h-10 min-w-0 flex-1 bg-transparent px-1 text-sm outline-none"
      />
      <span aria-live="polite" className="shrink-0 whitespace-nowrap text-xs font-semibold text-body">{dem}</span>
      <button type="button" aria-label="Kết quả cũ hơn" disabled={!kq.length} onClick={() => setViTri((v) => (v + 1) % kq.length)} className="btn btn-ghost btn-icon size-10 shrink-0">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m18 15-6-6-6 6" /></svg>
      </button>
      <button type="button" aria-label="Kết quả mới hơn" disabled={!kq.length} onClick={() => setViTri((v) => (v - 1 + kq.length) % kq.length)} className="btn btn-ghost btn-icon size-10 shrink-0">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <button type="button" aria-label="Đóng tìm tin" onClick={onClose} className="btn btn-ghost btn-icon size-10 shrink-0">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </button>
    </div>
  );
}

/** Ngày theo giờ Việt Nam (YYYY-MM-DD), để chia mốc ngày giữa các tin. */
const ngayVN = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso));

/** Mốc ngày như Zalo: "16:27 Thứ sáu, 13 tháng 11 năm 2026" (giờ của tin đầu tiên trong ngày). */
function MocNgay({ iso }: { iso: string }) {
  const d = new Date(iso);
  const tz = { timeZone: 'Asia/Ho_Chi_Minh' } as const;
  const gio = d.toLocaleTimeString('vi-VN', { ...tz, hour: '2-digit', minute: '2-digit' });
  const thu = d.toLocaleDateString('vi-VN', { ...tz, weekday: 'long' });
  const [ngay, thang, nam] = d.toLocaleDateString('en-GB', { ...tz, day: '2-digit', month: '2-digit', year: 'numeric' }).split('/');
  return (
    <div role="separator" className="my-2 flex items-center gap-3 text-xs text-muted">
      <span className="h-px flex-1 bg-line" />
      <span className="rounded-full bg-fill px-3 py-1 font-semibold text-body">{gio} {thu.charAt(0).toUpperCase() + thu.slice(1)}, {ngay}/{thang}/{nam}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

function MessageList({ id, kenh, seenAt, onReply, onPin, focusId, meId }: { id: string; kenh: Channel; seenAt: string | null; onReply: (m: Message) => void; onPin?: (m: Message) => void; focusId?: string | null; meId?: string }) {
  // Mở từ báo cáo nhu cầu tour: tải quanh đúng tin được trỏ tới, rồi cuộn tới và làm nổi bật.
  const { data, error, mutate: taiLai } = useSWR<{ items: Message[]; hasMore: boolean }>(focusId ? `/conversations/${id}/messages?around=${focusId}` : `/conversations/${id}/messages`, fetcher, { refreshInterval: 20_000 });
  const [suaTin, setSuaTin] = useState<Message | null>(null);
  const [xoaTin, setXoaTin] = useState<Message | null>(null);
  const [thongBao, setThongBao] = useState<{ chu: string; loi?: boolean } | null>(null);
  useEffect(() => {
    if (!thongBao) return;
    const h = setTimeout(() => setThongBao(null), thongBao.loi ? 8000 : 2500);
    return () => clearTimeout(h);
  }, [thongBao]);
  // Tin cũ đã tải thêm nằm ngoài SWR: thay đúng tin vừa đổi, hoặc bỏ tin vừa xoá.
  const doiTinCu = (moi: Message | null, idTin: string) => setOlder((o) => (moi ? o.map((x) => (x.id === idTin ? moi : x)) : o.filter((x) => x.id !== idTin)));
  const thaoTac: ThaoTacTin | undefined = meId
    ? {
        meId,
        onReact: (m: Message, emoji: ReactionKey) => {
          void post<{ warning?: string; message: Message }>(`/conversations/${id}/messages/${m.id}/reaction`, { emoji })
            .then((r) => {
              doiTinCu(r.message, m.id);
              void taiLai();
              if (r.warning) setThongBao({ chu: r.warning, loi: true });
            })
            .catch((e) => setThongBao({ chu: loiCua(e), loi: true }));
        },
        onEdit: setSuaTin,
        onDelete: setXoaTin,
      }
    : undefined;
  const daCuon = useRef<string | null>(null);
  const [, setSp] = useSearchParams();
  const { data: tags } = useSWR<TourTag[]>(`/conversations/${id}/tour-tags`, fetcher);
  const ghim = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of tags ?? []) m.set(t.message.id, [...(m.get(t.message.id) ?? []), t.tourName]);
    return m;
  }, [tags]);
  const [noiBat, setNoiBat] = useState<string | null>(null);
  const [danhDau, setDanhDau] = useState<{ id: string; q: string } | null>(null);
  useEffect(() => {
    const nghe = (e: Event) => setDanhDau((e as CustomEvent<{ id: string; q: string } | null>).detail);
    window.addEventListener('btt:tim-chat', nghe);
    return () => window.removeEventListener('btt:tim-chat', nghe);
  }, []);
  useEffect(() => {
    const nghe = (e: Event) => {
      const mid = (e as CustomEvent<string>).detail;
      const el = document.getElementById(`msg-${mid}`);
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setNoiBat(mid);
        setTimeout(() => setNoiBat((x) => (x === mid ? null : x)), 2000);
      } else {
        // Tin cũ chưa tải: tải lại quanh tin đó.
        setSp((cur) => { const n = new URLSearchParams(cur); n.set('m', mid); return n; }, { replace: true });
      }
    };
    window.addEventListener('btt:xem-tin', nghe);
    return () => window.removeEventListener('btt:xem-tin', nghe);
  }, [setSp]);
  useEffect(() => {
    if (!focusId || !data || daCuon.current === focusId) return;
    const el = document.getElementById(`msg-${focusId}`);
    if (el) {
      daCuon.current = focusId;
      el.scrollIntoView({ block: 'center' });
    }
  }, [focusId, data]);
  const [older, setOlder] = useState<Message[]>([]);
  const [hasOlder, setHasOlder] = useState<boolean | null>(null);
  const [dangTai, setDangTai] = useState(false);

  useEffect(() => {
    setOlder([]);
    setHasOlder(null);
  }, [id]);

  const coThem = hasOlder ?? data?.hasMore ?? false;
  const taiCu = async () => {
    const dau = older[0] ?? data?.items[0];
    if (!dau) return;
    setDangTai(true);
    try {
      const r = await fetcher<{ items: Message[]; hasMore: boolean }>(`/conversations/${id}/messages?before=${encodeURIComponent(dau.createdAt)}`);
      setOlder((o) => [...r.items, ...o]);
      setHasOlder(r.hasMore);
    } finally {
      setDangTai(false);
    }
  };

  const tatCa = [...older, ...(data?.items ?? [])];
  // "Khách đã xem" chỉ đặt dưới tin nhân viên mới nhất mà khung chat phía khách đã lấy về.
  const tinNhanVienCuoi = [...tatCa].reverse().find((m) => m.senderType === 'STAFF');
  const daXem = !!(seenAt && tinNhanVienCuoi && new Date(seenAt) >= new Date(tinNhanVienCuoi.createdAt));

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
    {/* column-reverse giữ khung cuộn ở tin mới nhất mà không cần tự cuộn bằng JS. */}
    <div data-khung-tin className="flex min-h-0 min-w-0 flex-1 flex-col-reverse overflow-x-hidden overflow-y-auto p-3 sm:p-4">
      <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-2">
        {coThem && (
          <button type="button" onClick={taiCu} disabled={dangTai} className={`${chipClass} self-center`}>
            {dangTai ? 'Đang tải...' : 'Xem tin cũ hơn'}
          </button>
        )}
        {tatCa.map((m, i) => (
          <Fragment key={m.id}>
          {(i === 0 || ngayVN(tatCa[i - 1].createdAt) !== ngayVN(m.createdAt)) && <MocNgay iso={m.createdAt} />}
          <div id={`msg-${m.id}`} className={`flex min-w-0 flex-col transition-colors duration-500 ${focusId === m.id || noiBat === m.id ? 'rounded-xl bg-amber-soft/60 p-1.5 ring-2 ring-amber-line' : ''}`}>
            <MessageBubble message={m} kenh={kenh} onReply={onReply} onPin={onPin} pinned={ghim.has(m.id)} tuKhoa={danhDau?.id === m.id ? danhDau.q : undefined} seen={daXem && m.id === tinNhanVienCuoi?.id} thaoTac={thaoTac} onCopied={() => setThongBao({ chu: 'Đã sao chép tin nhắn' })} />
            {ghim.get(m.id)?.map((ten, i) => (
              <span key={i} className={`mt-1 inline-flex max-w-full items-center gap-1.5 self-start rounded-lg border border-alert-line bg-brand-faint px-2 py-1 text-xs font-semibold text-brand-text ${m.senderType === 'CUSTOMER' ? '' : 'self-end'}`}>
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="shrink-0"><path d="M12 17v5M9 3h6l-1 6 3 3H7l3-3-1-6Z" /></svg>
                <span className="truncate">Tour: {ten}</span>
              </span>
            ))}
          </div>
          </Fragment>
        ))}
        {!data && !error && <p className="text-center text-sm text-muted">Đang tải tin nhắn...</p>}
        {error && <p className="text-center text-sm text-brand-text">Không tải được tin nhắn.</p>}
        {data && data.items.length === 0 && <p className="text-center text-sm text-muted">Chưa có tin nhắn nào.</p>}
      </div>
    </div>
      {thongBao && (
        <div role={thongBao.loi ? 'alert' : 'status'} className="pointer-events-none absolute inset-x-0 bottom-3 z-40 mx-auto w-fit max-w-[92%] rounded-xl bg-ink px-4 py-2.5 text-center text-sm text-surface shadow-lg">
          {thongBao.chu}
        </div>
      )}
      {suaTin && <SuaTinDialog id={id} m={suaTin} onClose={() => setSuaTin(null)} onXong={(moi) => { setSuaTin(null); doiTinCu(moi, moi.id); void taiLai(); }} />}
      {xoaTin && (
        <XoaTinDialog
          id={id}
          m={xoaTin}
          kenh={kenh}
          onClose={() => setXoaTin(null)}
          onXong={(canhBao) => { const idTin = xoaTin.id; setXoaTin(null); doiTinCu(null, idTin); void taiLai(); setThongBao({ chu: canhBao ?? 'Đã xoá tin nhắn', loi: !!canhBao }); }}
        />
      )}
    </div>
  );
}

/** Sửa chữ của tin mình đã gửi (web, app). Khách web/app thấy bản sửa kèm chữ "Đã chỉnh sửa". */
function SuaTinDialog({ id, m, onClose, onXong }: { id: string; m: Message; onClose: () => void; onXong: (moi: Message) => void }) {
  const [chu, setChu] = useState(m.text);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const luu = async (e: FormEvent) => {
    e.preventDefault();
    if (!chu.trim()) return setLoi('Tin nhắn đang trống');
    setDang(true);
    setLoi('');
    try {
      const r = await patch<{ message: Message }>(`/conversations/${id}/messages/${m.id}`, { text: chu });
      onXong(r.message);
    } catch (err) {
      setLoi(loiCua(err));
      setDang(false);
    }
  };
  return (
    <Dialog title="Chỉnh sửa tin nhắn" onClose={onClose}>
      <form onSubmit={luu} className="flex flex-col gap-4">
        <textarea aria-label="Nội dung tin nhắn" value={chu} onChange={(e) => setChu(e.target.value)} maxLength={4000} rows={5} autoFocus className={`${inputClass} min-h-28 resize-y py-2.5 leading-normal`} />
        <p className="text-xs text-muted">Khách thấy tin đã sửa kèm chữ "Đã chỉnh sửa".</p>
        <ErrorText>{loi}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryClass}>Huỷ</button>
          <button type="submit" disabled={dang || chu.trim() === m.text.trim()} className={primaryClass}>{dang ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
      </form>
    </Dialog>
  );
}

/** Xoá một tin (xoá mềm): ẩn khỏi khung chat và khung chat web/app của khách, admin toàn quyền khôi phục được ở mục Khôi phục. */
function XoaTinDialog({ id, m, kenh, onClose, onXong }: { id: string; m: Message; kenh: Channel; onClose: () => void; onXong: (canhBao?: string) => void }) {
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const khachKhongThuHoi = (kenh === 'ZALO' || kenh === 'FACEBOOK') && m.senderType !== 'CUSTOMER';
  const xoa = async () => {
    setDang(true);
    setLoi('');
    try {
      const r = await del(`/conversations/${id}/messages/${m.id}`) as { warning?: string };
      onXong(r?.warning);
    } catch (e) {
      setLoi(loiCua(e));
      setDang(false);
    }
  };
  return (
    <Dialog title="Xoá tin nhắn" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <blockquote className="line-clamp-4 whitespace-pre-line break-words rounded-lg border-l-[3px] border-field bg-fill px-3 py-2 text-sm">{m.text || (m.attachment ? `[${m.attachment.name}]` : '')}</blockquote>
        <p className="text-sm">
          Tin sẽ ẩn khỏi khung chat{kenh === 'WEB' || kenh === 'APP' ? ' và khỏi khung chat của khách' : ''}. Admin toàn quyền vẫn khôi phục được ở mục <strong>Khôi phục</strong>.
        </p>
        {khachKhongThuHoi && (
          <p role="note" className="rounded-lg border border-amber-line bg-amber-soft px-3 py-2 text-sm">
            {kenh === 'ZALO' ? 'Zalo' : 'Facebook'} không cho thu hồi tin đã gửi, khách vẫn thấy tin này trên {kenh === 'ZALO' ? 'Zalo' : 'Messenger'}.
          </p>
        )}
        <ErrorText>{loi}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryClass}>Huỷ</button>
          <button type="button" disabled={dang} onClick={() => void xoa()} className={primaryClass}>{dang ? 'Đang xoá...' : 'Xoá tin nhắn'}</button>
        </div>
      </div>
    </Dialog>
  );
}

function Composer({
  conv,
  onChange,
  replyTo,
  clearReply,
  chenLink,
}: {
  conv: Conversation;
  onChange: (c: Conversation) => unknown;
  replyTo: Message | null;
  clearReply: () => void;
  chenLink: { link: string; n: number } | null;
}) {
  const id = conv.id;
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  const { data: rules } = useSWR<{ enabled: boolean }[]>('/auto-replies', fetcher);
  const { sendTyping, typing } = useRealtime();
  const [draft, setDraft] = useState('');
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState(false);
  const [hoiLai, setHoiLai] = useState<string | null>(null);
  const lanGo = useRef(0);
  const [tep, setTep] = useState<File | null>(null);
  const [tepKho, setTepKho] = useState<TourFile | null>(null);
  const [moKho, setMoKho] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [sticker, setSticker] = useState<Sticker | null>(null);
  const stickerButton = useRef<HTMLButtonElement>(null);
  const closeStickers = useCallback(() => setStickerOpen(false), []);
  const { data: mauNhanh } = useSWR<Template[]>('/templates', fetcher);
  const { data: deals } = useSWR<Deal[]>(`/customers/${conv.customer.id}/deals`, fetcher);
  const goiPhimTat = /^\/[a-z0-9_-]*$/.test(draft) ? (mauNhanh ?? []).filter((t) => t.shortcut && t.shortcut.startsWith(draft.slice(1))).slice(0, 5) : [];
  const chonGoiY = (t: Template) => {
    void post(`/templates/${t.id}/use`).catch(() => undefined);
    go(prepareQuickReply(t.body, conv.customer.name, me?.fullName ?? '{tên nhân viên}', deals?.find((d) => d.status === 'PENDING') ?? deals?.[0]));
    requestAnimationFrame(() => textarea.current?.focus());
  };
  const textarea = useRef<HTMLTextAreaElement>(null);
  const caret = useRef({ start: 0, end: 0 });
  const chonTep = useRef<HTMLInputElement>(null);
  const xemTruoc = useMemo(() => (tep && tep.type.startsWith('image/') ? URL.createObjectURL(tep) : null), [tep]);
  useEffect(
    () => () => {
      if (xemTruoc) URL.revokeObjectURL(xemTruoc);
    },
    [xemTruoc],
  );

  useEffect(() => {
    setDraft('');
    setLoi('');
    setTep(null);
    setTepKho(null);
    setMoKho(false);
    setSticker(null);
    setStickerOpen(false);
  }, [id]);

  // Khung gõ 1 dòng, tự cao theo nội dung (tối đa max-h-28 trên điện thoại, max-h-40 trên máy tính, rồi cuộn).
  // Khung soạn có giới hạn chiều cao: gõ dài làm khung soạn phải cuộn thì giữ dòng nút (sticker, đính kèm, Gửi)
  // luôn ở trong tầm nhìn, không bị đẩy xuống dưới (chủ dự án báo 2026-12-07 trên điện thoại).
  useEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
    const khung = el.closest<HTMLElement>('.chat-composer');
    if (khung && khung.scrollHeight > khung.clientHeight) khung.scrollTop = khung.scrollHeight;
  }, [draft]);

  /** Kiểm tra sơ bộ cho người dùng khỏi chờ tải lên rồi mới biết lỗi. Backend kiểm tra lại theo nội dung file. */
  const nhanTep = (f: File | undefined | null) => {
    if (!f) return;
    setSticker(null);
    const anh = ['image/jpeg', 'image/png', 'image/webp'].includes(f.type);
    if (!anh && f.type !== 'application/pdf') return setLoi('Chỉ gửi được ảnh (JPG, PNG, WebP) hoặc file PDF');
    if (anh && f.size > 10 * 1024 * 1024) return setLoi('Ảnh quá lớn, tối đa 10 MB');
    if (!anh && f.size > 20 * 1024 * 1024) return setLoi('File PDF quá lớn, tối đa 20 MB');
    if (!anh && conv.channel === 'ZALO' && f.size > 5 * 1024 * 1024) return setLoi('Zalo chỉ nhận file PDF tối đa 5 MB');
    setLoi('');
    setTep(f);
    setTepKho(null);
  };

  const go = useCallback(
    (v: string) => {
      setDraft(v);
      // Báo đang gõ tối đa mỗi 5 giây: đồng nghiệp thấy "đang soạn tin" và được hỏi lại nếu bấm gửi cùng lúc.
      if (v && Date.now() - lanGo.current > 5000) {
        lanGo.current = Date.now();
        sendTyping(id);
      }
    },
    [id, sendTyping],
  );
  const chooseQuick = (body: string) => {
    const value = prepareQuickReply(body, conv.customer.name, me?.fullName ?? '{tên nhân viên}', deals?.find((d) => d.status === 'PENDING') ?? deals?.[0]);
    const next = insertAtCursor(draft, value, caret.current.start, caret.current.end);
    go(next);
    setQuickOpen(false);
    requestAnimationFrame(() => { textarea.current?.focus(); const position = caret.current.start + value.length; textarea.current?.setSelectionRange(position, position); });
  };

  // Link bài viết Zalo chọn từ menu ⋯: chèn vào ô soạn tin (nối cuối nếu đang có chữ), sale kiểm tra rồi bấm Gửi.
  const nLinkDaChen = useRef(0);
  useEffect(() => {
    if (!chenLink || chenLink.n === nLinkDaChen.current) return;
    nLinkDaChen.current = chenLink.n;
    setSticker(null);
    go(draft.trim() ? `${draft.replace(/\s+$/, '')}\n${chenLink.link}` : chenLink.link);
    requestAnimationFrame(() => textarea.current?.focus());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chenLink]);

  const guiThat = async (confirm: boolean) => {
    const nd = draft.trim();
    if ((!nd && !tep && !tepKho && !sticker) || dangGui) return;
    setDangGui(true);
    setLoi('');
    try {
      if (sticker) {
        await post(`/conversations/${id}/messages/sticker`, { stickerId: sticker.id, ...(confirm ? { confirm: true } : {}), ...(replyTo ? { replyToId: replyTo.id } : {}) });
        if (me?.id) rememberSticker(me.id, sticker.id);
      } else if (tep) {
        const f = new FormData();
        f.append('file', tep);
        if (nd) f.append('text', nd);
        if (confirm) f.append('confirm', 'true');
        if (replyTo) f.append('replyToId', replyTo.id);
        await postForm(`/conversations/${id}/messages/file`, f);
      } else {
        const link = tepKho && await post<{ url: string }>(`/tour-library/${tepKho.id}/share`);
        const text = tepKho && link ? [nd, tepKho.name, link.url].filter(Boolean).join('\n') : nd;
        if (Array.from(text).length > 4000) {
          setLoi('Tin nhắn kèm link tệp quá dài. Hãy rút ngắn lời nhắn rồi gửi lại.');
          return;
        }
        await post(`/conversations/${id}/messages`, { text, ...(confirm ? { confirm: true } : {}), ...(replyTo ? { replyToId: replyTo.id } : {}) });
      }
      setTep(null);
      setTepKho(null);
      if (!sticker) setDraft('');
      setSticker(null);
      setHoiLai(null);
      clearReply();
      lanGo.current = 0;
    } catch (err) {
      if (err instanceof ApiError && err.code === 'OTHER_ACTIVE') setHoiLai(err.message);
      else setLoi(loiCua(err));
    } finally {
      setDangGui(false);
    }
  };
  const gui = (e: FormEvent) => {
    e.preventDefault();
    void guiThat(false);
  };

  const quyTacBat = rules?.filter((r) => r.enabled).length ?? 0;
  const autoText = !conv.autoReplyOn ? 'Đang tắt cho khách này' : conv.mode === 'STAFF' ? 'Tạm dừng vì nhân viên đang nhắn' : `${quyTacBat} quy tắc đang bật`;
  const dangSoan = typing[id];
  const bot = CHANNEL[conv.channel].bot;
  const goiY =
    conv.role === 'SUPPORT'
      ? conv.mode === 'BOT'
        ? `Đã chia cho ${conv.assignee?.fullName} nhưng chưa ai trả lời. Bạn trả lời trước thì nhận khách.`
        : `${conv.assignee?.fullName} phụ trách khách này. Tin bạn gửi ghi là hỗ trợ ${conv.assignee?.fullName}.`
      : conv.mode === 'BOT'
        ? conv.role === 'OWNER'
          ? `Bạn phụ trách khách này, ${bot} đang trả lời. Bạn trả lời thì ${bot} dừng.`
          : `${bot} đang trả lời khách này. Bạn trả lời thì nhận khách, ${bot} dừng.`
        : null;

  return (
    <div className="chat-composer max-h-[55%] overflow-y-auto max-md:max-h-1/2 max-md:pb-[max(8px,env(safe-area-inset-bottom))] flex min-w-0 shrink-0 flex-col gap-1.5 border-t border-line bg-surface px-3 py-2 sm:px-4">
      <div className="flex min-w-0 items-center gap-2 text-xs text-body">
        <span className="-my-2 flex shrink-0 origin-left scale-[0.8]">
          <Switch
            checked={conv.autoReplyOn}
            label="Bật trả lời tự động cho hội thoại này"
            onChange={(v) => patch<Conversation>(`/conversations/${id}`, { autoReplyOn: v }).then(onChange)}
          />
        </span>
        <span className="-ml-1.5 shrink-0 whitespace-nowrap">
          <strong className="font-semibold">Tự động</strong> · {autoText}
        </span>
        {goiY && <span className="hidden min-w-0 flex-1 truncate text-muted md:inline" title={goiY}>· {goiY}</span>}
        <Link to="/templates" className="ml-auto flex min-h-8 shrink-0 items-center px-1 text-xs text-body underline">
          Mẫu nhanh
        </Link>
      </div>

      {(dangSoan || conv.activeOther) && (
        <div role="status" className="flex items-center gap-2 text-xs font-medium text-amber-ink">
          <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-typing" />
          {dangSoan ? `${dangSoan} đang soạn tin cho khách này` : `${conv.activeOther?.fullName} đang nhắn với khách này`}
        </div>
      )}

      {replyTo && (
        <div className="flex items-center gap-2 rounded-lg border-l-4 border-brand bg-page py-1 pl-2.5 pr-1 text-[0.8125rem]">
          <span className="min-w-0 flex-1 truncate">
            Trả lời: <span className="text-body">“{replyTo.text}”</span>
          </span>
          <button
            type="button"
            onClick={clearReply}
            aria-label="Bỏ trích tin"
            className="btn btn-ghost btn-icon btn-sm shrink-0"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      )}
      {sticker && <div className="flex items-center gap-3 rounded-xl border border-line bg-page p-2">
        <img src={linkTep(sticker.url)} alt={sticker.name} className="size-16 object-contain" />
        <span className="min-w-0 flex-1 text-sm"><strong className="block truncate">{sticker.name}</strong><span className="text-xs text-muted">Bấm Gửi để gửi sticker. Nội dung đang soạn được giữ lại.</span></span>
        <button type="button" disabled={dangGui} className={secondaryClass} onClick={() => setSticker(null)}>Bỏ chọn</button>
      </div>}
      {stickerOpen && <StickerPicker anchor={stickerButton} userId={me?.id ?? ''} onClose={closeStickers} onSelect={(s) => { setSticker(s); setTep(null); setTepKho(null); setStickerOpen(false); stickerButton.current?.focus(); }} />}
      {tepKho && <div className="flex items-center gap-3 rounded-xl border border-line bg-page p-2">
        <Icon name="receipt" />
        <span className="min-w-0 flex-1 text-sm">
          <strong className="block truncate">{tepKho.name}</strong>
          <span className="block truncate text-xs text-muted">{tepKho.folder} · Gửi dưới dạng link tải</span>
        </span>
        <button type="button" className={secondaryClass} disabled={dangGui} onClick={() => setTepKho(null)}>Gỡ</button>
      </div>}
      {moKho && <Dialog title="Chọn tệp từ kho tài liệu" onClose={() => setMoKho(false)}>
        <TourFileLibrary onSelect={(file) => {
          setTepKho(file);
          setTep(null);
          setSticker(null);
          setMoKho(false);
          setLoi('');
        }} />
      </Dialog>}
      {tep && (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-page py-1 pl-1.5 pr-1 text-[0.8125rem]">
          {xemTruoc ? (
            <img src={xemTruoc} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
          ) : (
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-surface text-xs font-bold text-brand">
              PDF
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{tep.name}</span>
            <span className="block text-xs text-body">{dungLuong(tep.size)}</span>
          </span>
          <button
            type="button"
            onClick={() => setTep(null)}
            aria-label="Bỏ file đính kèm"
            className="btn btn-ghost btn-icon btn-sm shrink-0"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      )}
      {goiPhimTat.length > 0 && <ul aria-label="Gợi ý phím tắt" className="mb-2 overflow-hidden rounded-xl border border-line bg-surface shadow-sm">{goiPhimTat.map((t) => <li key={t.id}><button type="button" onClick={() => chonGoiY(t)} className="flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm hover:bg-brand-soft"><code className="rounded bg-fill px-1.5 font-mono text-xs">/{t.shortcut}</code><strong className="truncate">{t.title}</strong></button></li>)}</ul>}
      <form onSubmit={gui} className="composer-input flex items-end gap-1.5 rounded-xl border border-field bg-surface p-1.5 focus-within:border-brand">
        <button type="button" className="btn btn-secondary btn-icon shrink-0" disabled={dangGui}
          onClick={() => setMoKho(true)} aria-label="Chọn tệp từ kho tài liệu" title="Kho tài liệu">
          <Icon name="receipt" size={20} />
        </button>
        <button ref={stickerButton} type="button" disabled={dangGui} aria-label="Chọn sticker" aria-expanded={stickerOpen} aria-controls="chat-sticker-picker" title="Sticker" onClick={() => setStickerOpen((v) => !v)} className={`btn btn-secondary btn-icon shrink-0 ${stickerOpen ? 'is-on' : ''}`}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M8 14s1 3 4 3 4-3 4-3M8 8h1M15 8h1" /></svg></button>
        <input
          ref={chonTep}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          hidden
          onChange={(e) => {
            nhanTep(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => chonTep.current?.click()}
          aria-label={conv.channel === 'ZALO' ? 'Đính kèm ảnh hoặc PDF (tối đa 5 MB) gửi qua Zalo' : 'Đính kèm ảnh hoặc PDF'}
          title={conv.channel === 'ZALO' ? 'Zalo: ảnh lớn tự nén cho vừa 1 MB, PDF tối đa 5 MB' : undefined}
          className="btn btn-secondary btn-icon shrink-0"
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m21 12-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9" />
          </svg>
        </button>
        <textarea
          ref={textarea}
          rows={1}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
              e.preventDefault();
              void guiThat(false);
            }
          }}
          aria-label="Tin nhắn gửi khách"
          placeholder="Nhập tin nhắn gửi khách"
          value={draft}
          onChange={(e) => go(e.target.value)}
          onSelect={(e) => { caret.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
          onPaste={(e) => {
            const f = Array.from(e.clipboardData.files)[0];
            if (f) {
              e.preventDefault();
              nhanTep(f);
            }
          }}
          maxLength={4000}
          className="max-h-28 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-1 py-2.5 text-sm leading-normal md:max-h-40"
        />
        <button type="button" title="Câu trả lời nhanh" aria-label="Câu trả lời nhanh" className="btn btn-soft btn-icon shrink-0" onClick={() => setQuickOpen(true)}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg></button>
        <button type="submit" disabled={dangGui || (!draft.trim() && !tep && !tepKho && !sticker)} className={primaryClass}>
          {dangGui ? 'Đang gửi…' : 'Gửi'}
        </button>
      </form>
      <ErrorText>{loi}</ErrorText>

      {hoiLai && (
        <Dialog title="Đồng nghiệp đang nhắn" onClose={() => setHoiLai(null)}>
          <p className="text-sm text-body">{hoiLai} Khách có thể nhận 2 câu trả lời gần nhau.</p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondaryClass} onClick={() => setHoiLai(null)}>
              Để tôi chờ
            </button>
            <button type="button" className={primaryClass} disabled={dangGui} onClick={() => void guiThat(true)}>
              Vẫn gửi
            </button>
          </div>
        </Dialog>
      )}
      {quickOpen && <QuickReplyPicker onClose={() => { setQuickOpen(false); requestAnimationFrame(() => textarea.current?.focus()); }} onChoose={chooseQuick} />}
    </div>
  );
}

/** Tắt báo "khách cần nhân viên": bắt buộc chọn lý do, lưu vào nhật ký nội bộ. */
function TatBaoDialog({ conv, onClose, onDone }: { conv: Conversation; onClose: () => void; onDone: (c: Conversation) => unknown }) {
  // Giữ lần báo lúc mở hộp: khách đòi gặp lại trong lúc đang chọn thì backend từ chối, không tắt nhầm lần mới.
  const [lanBao] = useState(conv.contactRequestedAt ?? null);
  const [lyDo, setLyDo] = useState('');
  const [note, setNote] = useState('');
  const [loi, setLoi] = useState('');
  const [dang, setDang] = useState(false);

  const gui = async (e: FormEvent) => {
    e.preventDefault();
    if (!lyDo) return setLoi('Chọn một lý do');
    if (lyDo === 'KHAC' && !note.trim()) return setLoi('Ghi rõ lý do tắt báo');
    setDang(true);
    setLoi('');
    try {
      await onDone(await post<Conversation>(`/conversations/${conv.id}/dismiss-contact`, { reason: lyDo, ...(note.trim() ? { note: note.trim() } : {}), ...(lanBao ? { requestedAt: lanBao } : {}) }));
      onClose();
    } catch (err) {
      setLoi(loiCua(err));
      setDang(false);
    }
  };

  return (
    <Dialog title="Tắt báo cần nhân viên" onClose={onClose}>
      <form onSubmit={gui} className="flex flex-col gap-3">
        <fieldset className="flex flex-col">
          <legend className="mb-1 text-sm font-semibold">Vì sao tắt báo?</legend>
          {LY_DO_TAT_BAO.map((l) => (
            <label key={l.ma} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${lyDo === l.ma ? 'bg-brand-soft' : 'hover:bg-fill'}`}>
              <input type="radio" name="ly-do-tat-bao" value={l.ma} checked={lyDo === l.ma} onChange={() => { setLyDo(l.ma); setLoi(''); }} className="size-4 shrink-0 accent-brand" />
              <span className="min-w-0">{l.ten}{l.mo && <span className="block text-xs text-muted">{l.mo}</span>}</span>
            </label>
          ))}
        </fieldset>
        <Field label={lyDo === 'KHAC' ? 'Ghi rõ lý do' : 'Ghi chú (không bắt buộc)'}>
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={inputClass} />
        </Field>
        <p className="text-xs text-muted">Lý do và tên bạn được lưu trong nhật ký nội bộ, khách không thấy. Khách cần gặp nhân viên lần nữa thì hệ thống vẫn báo. Khách cần gọi lại sau thì dùng Hẹn nhắc lại.</p>
        <ErrorText>{loi}</ErrorText>
        <div className="mt-1 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryClass}>Huỷ</button>
          <button type="submit" disabled={dang} className={primaryClass}>Tắt báo</button>
        </div>
      </form>
    </Dialog>
  );
}

function HandoverDialog({ conv, onClose, onDone }: { conv: Conversation; onClose: () => void; onDone: (c: Conversation) => unknown }) {
  const { data: colleagues, error } = useSWR<(Person & { onDuty: boolean })[]>('/users/colleagues', fetcher);
  const ds = colleagues?.filter((c) => c.id !== conv.assignee?.id) ?? [];
  const [toUserId, setTo] = useState('');
  const [note, setNote] = useState('');
  const [loi, setLoi] = useState('');
  const [dang, setDang] = useState(false);

  const gui = async (e: FormEvent) => {
    e.preventDefault();
    if (!toUserId) {
      setLoi('Chọn người nhận');
      return;
    }
    setDang(true);
    setLoi('');
    try {
      await onDone(await post<Conversation>(`/conversations/${conv.id}/handover`, { toUserId, ...(note.trim() ? { note: note.trim() } : {}) }));
      onClose();
    } catch (err) {
      setLoi(loiCua(err));
      setDang(false);
    }
  };

  return (
    <Dialog title="Chuyển khách cho đồng nghiệp" onClose={onClose}>
      <form onSubmit={gui} className="flex flex-col gap-3">
        <Field label="Người nhận">
          <select value={toUserId} onChange={(e) => setTo(e.target.value)} className={inputClass}>
            <option value="">{colleagues ? (ds.length ? 'Chọn đồng nghiệp' : 'Không có đồng nghiệp nào') : 'Đang tải...'}</option>
            {ds.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName}
                {c.onDuty ? '' : ' (đang nghỉ)'}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ghi chú cho người nhận (không bắt buộc)">
          <textarea
            rows={3}
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: khách hỏi đoàn 20 người, đã báo giá sơ bộ"
            className="w-full resize-y rounded-lg border border-field px-3 py-2.5 text-sm"
          />
        </Field>
        <p className="text-xs text-muted">Ghi chú nằm trong log nội bộ, khách không thấy.</p>
        <ErrorText>{error ? 'Không tải được danh sách đồng nghiệp.' : loi}</ErrorText>
        <div className="mt-1 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryClass}>
            Huỷ
          </button>
          <button type="submit" disabled={dang} className={primaryClass}>
            Chuyển
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Admin toàn quyền xoá hội thoại: chuyển vào tab Khôi phục (xoá mềm). Xoá hẳn khỏi database ở tab Khôi phục. */
function XoaHoiThoaiDialog({ id, ten, onClose, onXong }: { id: string; ten: string; onClose: () => void; onXong: () => void }) {
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const xoa = async () => {
    setDang(true);
    setLoi('');
    try {
      await del(`/conversations/${id}`);
      onXong();
    } catch (e) {
      setLoi(loiCua(e));
      setDang(false);
    }
  };
  return (
    <Dialog title="Xoá hội thoại" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          Xoá hội thoại với <strong>{ten}</strong>? Hội thoại sẽ chuyển vào mục <strong>Khôi phục</strong>, chỉ admin toàn quyền thấy. Bạn có thể khôi phục lại hoặc xoá hẳn ở đó. Nếu khách nhắn tin mới, hội thoại sẽ hiện lại với các tin mới.
        </p>
        <ErrorText>{loi}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryClass}>Huỷ</button>
          <button type="button" disabled={dang} onClick={() => void xoa()} className={primaryClass}>
            {dang ? 'Đang xoá...' : 'Xoá hội thoại'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

type KetQuaDongBo = { them: number; tong: number; sua?: number; cuNhat?: string | null };

/** Câu báo kết quả đồng bộ, ví dụ "Thêm 3 tin mới, sửa lại 1 tin cũ (ảnh, link). Zalo trả 42 tin, cũ nhất ngày 13/11/2026." */
function cauKetQua(kq: KetQuaDongBo) {
  if (kq.tong === 0) return 'Zalo không trả tin nào trong 30 ngày gần đây.';
  const viec = [kq.them ? `thêm ${kq.them} tin mới` : '', kq.sua ? `sửa lại ${kq.sua} tin cũ (ảnh, link)` : ''].filter(Boolean).join(', ');
  const dau = viec ? `${viec[0].toUpperCase()}${viec.slice(1)}.` : 'Không có tin mới, mọi tin đã có sẵn.';
  return `${dau} Zalo trả ${kq.tong} tin${kq.cuNhat ? `, cũ nhất ngày ${new Date(kq.cuNhat).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })}` : ''}.`;
}

/**
 * Admin kéo tin cũ của khách Zalo từ Zalo về hội thoại (chỉ ghi lại, không báo nhân viên, không trả lời tự động).
 * Xong thì đóng hộp và báo kết quả ở góc dưới (chủ dự án yêu cầu 2026-12-01: trước đây đồng bộ xong không thấy báo gì); lỗi thì giữ hộp, báo lỗi.
 */
function DongBoZaloDialog({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: (chu: string) => void }) {
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const chay = async () => {
    setDang(true);
    setLoi('');
    try {
      const kq = await post<KetQuaDongBo>(`/conversations/${id}/zalo-history`);
      await globalMutate((k) => typeof k === 'string' && k.startsWith(`/conversations/${id}`), undefined, { revalidate: true });
      onDone(cauKetQua(kq));
    } catch (e) {
      setLoi(loiCua(e));
      setDang(false);
    }
  };
  return (
    <Dialog title="Đồng bộ tin cũ từ Zalo" onClose={dang ? () => undefined : onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">Lấy lại toàn bộ tin giữa OA và khách này trong 30 ngày gần đây từ Zalo. Tin đã có trong hệ thống được bỏ qua, tin ảnh / link cũ được sửa lại cho đúng, địa điểm khách hỏi được tự nhận diện theo ngày của từng tin. Việc này chỉ ghi lại lịch sử, không gửi gì cho khách và không báo nhân viên.</p>
        {dang && (
          <p role="status" className="flex items-center gap-2.5 rounded-lg border border-line bg-fill px-3 py-2 text-sm">
            <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
            Đang lấy tin từ Zalo, có thể mất vài chục giây. Xong sẽ tự đóng và báo kết quả.
          </p>
        )}
        <ErrorText>{loi}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" disabled={dang} onClick={onClose} className={secondaryClass}>Đóng</button>
          <button type="button" disabled={dang} onClick={() => void chay()} className={primaryClass}>{dang ? 'Đang đồng bộ...' : loi ? 'Thử lại' : 'Đồng bộ'}</button>
        </div>
      </div>
    </Dialog>
  );
}

type TrangThaiTaiKhoan = {
  account: { phone: string; createdAt: string; lastLoginAt: string | null; isActive: boolean } | null;
  canCreate: boolean;
  reason: 'NEED_PHONE' | 'NEED_CLOSED_DEAL' | null;
};

/**
 * Tài khoản app Mobile của khách (chủ dự án chốt 2026-11-16): sale tạo khi khách đã có SĐT và đã chốt tour.
 * Mật khẩu chỉ hiện một lần ngay sau khi tạo hoặc cấp lại, kèm câu soạn sẵn để gửi khách.
 */
function TaiKhoanAppDialog({ id, onClose, onNeedPhone }: { id: string; onClose: () => void; onNeedPhone: () => void }) {
  const { data, error, mutate } = useSWR<TrangThaiTaiKhoan>(`/conversations/${id}/app-account`, fetcher);
  const [kq, setKq] = useState<{ phone: string; password: string; created: boolean } | null>(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [hoiCapLai, setHoiCapLai] = useState(false);
  const [daChep, setDaChep] = useState(false);

  const tao = async () => {
    setDang(true);
    setLoi('');
    try {
      setKq(await post<{ phone: string; password: string; created: boolean }>(`/conversations/${id}/app-account`));
      void mutate();
    } catch (err) {
      setLoi(loiCua(err));
    } finally {
      setDang(false);
      setHoiCapLai(false);
    }
  };
  const tinGuiKhach = kq
    ? `Dạ BenThanh Tourist gửi anh/chị tài khoản app BenThanh Tourist:\n- Số điện thoại đăng nhập: ${kq.phone}\n- Mật khẩu: ${kq.password}\nAnh/chị đăng nhập rồi đổi mật khẩu trong mục Tài khoản để bảo mật nhé ạ.`
    : '';
  const chep = async () => {
    try {
      await navigator.clipboard.writeText(tinGuiKhach);
      setDaChep(true);
    } catch {
      setLoi('Trình duyệt không cho sao chép, bạn bôi đen rồi sao chép tay nhé.');
    }
  };
  const ngayGio = (s: string) => new Date(s).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

  return (
    <Dialog title="Tài khoản app của khách" onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm">
        {!data && !error && <p role="status" className="text-muted">Đang kiểm tra...</p>}
        {error && <ErrorText>{loiCua(error)}</ErrorText>}

        {kq ? (
          <>
            <p className="text-body">{kq.created ? 'Đã tạo tài khoản app.' : 'Đã cấp lại mật khẩu, máy đang đăng nhập của khách sẽ phải đăng nhập lại.'} Mật khẩu <strong>chỉ hiện lần này</strong>, bạn gửi ngay cho khách nhé.</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-line bg-fill p-3">
              <dt className="text-muted">Đăng nhập</dt>
              <dd className="font-semibold">{kq.phone}</dd>
              <dt className="text-muted">Mật khẩu</dt>
              <dd className="select-all font-mono text-lg font-bold tracking-widest">{kq.password}</dd>
            </dl>
            <textarea readOnly value={tinGuiKhach} rows={4} aria-label="Tin soạn sẵn gửi khách" className={`${inputClass} text-xs`} />
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryClass} onClick={onClose}>Đóng</button>
              <button type="button" className={primaryClass} onClick={() => void chep()}>{daChep ? 'Đã sao chép' : 'Sao chép tin gửi khách'}</button>
            </div>
          </>
        ) : data?.account ? (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted">Đăng nhập</dt>
              <dd className="font-semibold">{data.account.phone}</dd>
              <dt className="text-muted">Tạo lúc</dt>
              <dd>{ngayGio(data.account.createdAt)}</dd>
              <dt className="text-muted">Đăng nhập gần nhất</dt>
              <dd>{data.account.lastLoginAt ? ngayGio(data.account.lastLoginAt) : 'Chưa đăng nhập lần nào'}</dd>
            </dl>
            {hoiCapLai ? (
              <p className="rounded-lg bg-brand-soft p-3 text-alert-ink">Cấp mật khẩu mới thì mật khẩu cũ hết dùng và khách đang đăng nhập sẽ bị đăng xuất. Tiếp tục?</p>
            ) : (
              <p className="text-muted">Khách quên mật khẩu thì bấm Cấp lại mật khẩu để tạo mật khẩu mới gửi khách.</p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryClass} onClick={hoiCapLai ? () => setHoiCapLai(false) : onClose}>{hoiCapLai ? 'Huỷ' : 'Đóng'}</button>
              <button type="button" className={primaryClass} disabled={dang} onClick={hoiCapLai ? () => void tao() : () => setHoiCapLai(true)}>{dang ? 'Đang tạo...' : hoiCapLai ? 'Cấp mật khẩu mới' : 'Cấp lại mật khẩu'}</button>
            </div>
          </>
        ) : data ? (
          <>
            <p className="text-body">Khách chưa có tài khoản app. Tài khoản đăng nhập bằng số điện thoại của khách, mật khẩu do máy tạo ngẫu nhiên (6 ký tự gồm chữ hoa, chữ thường và số).</p>
            {data.reason === 'NEED_PHONE' && <p className="rounded-lg bg-fill p-3">Khách chưa có số điện thoại. Cập nhật số điện thoại trước khi tạo tài khoản.</p>}
            {data.reason === 'NEED_CLOSED_DEAL' && <p className="rounded-lg bg-fill p-3">Chỉ tạo tài khoản cho khách đã chốt tour. Bạn chốt tour cho khách trước nhé.</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryClass} onClick={onClose}>Đóng</button>
              {data.reason === 'NEED_PHONE' ? (
                <button type="button" className={primaryClass} onClick={onNeedPhone}>Cập nhật số điện thoại</button>
              ) : (
                <button type="button" className={primaryClass} disabled={!data.canCreate || dang} onClick={() => void tao()}>{dang ? 'Đang tạo...' : 'Tạo tài khoản'}</button>
              )}
            </div>
          </>
        ) : null}
        <ErrorText>{loi}</ErrorText>
      </div>
    </Dialog>
  );
}
