import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import useSWR from 'swr';
import { BIEU_CAM } from '../inbox/MessageBubble';
import { ErrorText, primaryClass } from '../ui';
import { ApiError, fetcher, linkTep, loiCua, patch, post, postForm } from '@/lib/api';
import { gioTin } from '@/lib/labels';
import { CHU_TAT_CA, NHAC_TAT_CA, TEN_VAI_TRO, tenGoi, type ChiTietNoiBo, type TinNoiBo, type TrangTin } from '@/lib/noibo';
import { useRealtime } from '@/lib/realtime';
import type { Me, ReactionKey } from '@/lib/types';
import { AnhChat } from './NoiBoList';
import { NoiBoInfo } from './NoiBoInfo';

const EMOJI = Object.fromEntries(BIEU_CAM.map((b) => [b.key, b.emoji])) as Record<ReactionKey, string>;
/** Emoji hay dùng để chèn vào tin (bàn phím điện thoại vẫn có đủ emoji). */
const EMOJI_CHEN = ['😀', '😂', '😊', '😍', '🥰', '😉', '😎', '🤔', '😅', '😭', '😡', '👍', '👏', '🙏', '💪', '❤️', '🎉', '🔥', '✅', '⭐', '☀️', '✈️', '🏖️', '📌'];
const SO_TIN_MOI_LAN = 50;

const boDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const Icon = ({ d, size = 18 }: { d: ReactNode; size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const I = {
  back: <path d="m15 18-6-6 6-6" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></>,
  pin: <path d="M12 17v5M9 3h6l-1 6 3 3H7l3-3z" />,
  reply: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 6 6v4" /></>,
  smile: <><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" /></>,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  recall: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  x: <path d="m6 6 12 12M6 18 18 6" />,
  clip: <path d="m21 12-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9" />,
  file: <><path d="M14 3H6v18h12V7z" /><path d="M14 3v4h4" /></>,
};

/** Chữ của tin, tô đậm "@Họ Tên" của thành viên và "@Tất cả". */
function ChuTin({ text, ten, sang }: { text: string; ten: string[]; sang: boolean }) {
  const phan = useMemo(() => {
    const ds = [...new Set([CHU_TAT_CA, ...ten])].filter(Boolean).sort((a, b) => b.length - a.length);
    if (!ds.length || !text.includes('@')) return [text];
    const re = new RegExp(`@(${ds.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    const out: ReactNode[] = [];
    let cuoi = 0;
    for (const m of text.matchAll(re)) {
      out.push(text.slice(cuoi, m.index));
      out.push(<strong key={m.index} className={sang ? 'underline' : 'text-brand-text'}>{m[0]}</strong>);
      cuoi = (m.index ?? 0) + m[0].length;
    }
    out.push(text.slice(cuoi));
    return out;
  }, [text, ten]);
  return <>{phan}</>;
}

function DinhKem({ a }: { a: NonNullable<TinNoiBo['attachment']> }) {
  const url = linkTep(a.url);
  if (a.type.startsWith('image/')) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <img src={url} alt={a.name} loading="lazy" className="max-h-64 max-w-full rounded-lg object-contain" />
      </a>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg bg-surface px-3 py-2 text-ink ring-1 ring-line">
      <Icon d={I.file} />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{a.name}</span>
      <span className="shrink-0 text-xs text-muted">{Math.max(1, Math.round(a.size / 1024))} KB</span>
    </a>
  );
}

type ThaoTac = {
  onReply: (m: TinNoiBo) => void;
  onEdit: (m: TinNoiBo) => void;
  onLoi: (s: string) => void;
};

function Tin({ m, minh, nhom, laDau, ten, anh, daXem, tt }: { m: TinNoiBo; minh: boolean; nhom: boolean; laDau: boolean; ten: string[]; anh: string | null; daXem: ReactNode; tt: ThaoTac }) {
  const [chonBieuCam, setChonBieuCam] = useState(false);
  const goi = (p: Promise<unknown>) => void p.catch((e) => tt.onLoi(loiCua(e)));
  if (m.system) return <div id={`tin-${m.id}`} className="my-1.5 max-w-[90%] self-center rounded-full bg-line px-3 py-1 text-center text-xs text-neutral-ink">{m.text}</div>;

  const dem: Record<string, string[]> = {};
  for (const r of m.reactions) (dem[r.emoji] ??= []).push(r.name);
  const nut = !m.recalled && (
    <div className="flex shrink-0 items-center gap-0.5 self-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-md:hidden max-md:group-focus-within:flex">
      <div className="relative">
        <button type="button" aria-label="Thả biểu cảm" aria-expanded={chonBieuCam} onClick={() => setChonBieuCam(!chonBieuCam)} className="btn btn-ghost btn-icon btn-sm text-muted"><Icon d={I.smile} size={16} /></button>
        {chonBieuCam && (
          <div className={`absolute bottom-full z-20 mb-1 flex gap-0.5 rounded-full border border-line bg-surface p-1 shadow-lg ${minh ? 'right-0' : 'left-0'}`} onMouseLeave={() => setChonBieuCam(false)}>
            {BIEU_CAM.map((b) => (
              <button key={b.key} type="button" title={b.ten} aria-label={b.ten} onClick={() => { setChonBieuCam(false); goi(post(`/noi-bo/messages/${m.id}/react`, { emoji: b.key })); }} className="grid size-9 place-items-center rounded-full text-xl hover:bg-fill">{b.emoji}</button>
            ))}
          </div>
        )}
      </div>
      <button type="button" aria-label="Trả lời" title="Trả lời" onClick={() => tt.onReply(m)} className="btn btn-ghost btn-icon btn-sm text-muted"><Icon d={I.reply} size={16} /></button>
      <button type="button" aria-label={m.pinnedAt ? 'Bỏ ghim tin' : 'Ghim tin'} title={m.pinnedAt ? 'Bỏ ghim' : 'Ghim tin'} onClick={() => goi(post(`/noi-bo/messages/${m.id}/pin`, { pinned: !m.pinnedAt }))} className={`btn btn-ghost btn-icon btn-sm ${m.pinnedAt ? 'text-brand-text' : 'text-muted'}`}><Icon d={I.pin} size={16} /></button>
      {minh && !m.attachment && <button type="button" aria-label="Sửa tin" title="Sửa" onClick={() => tt.onEdit(m)} className="btn btn-ghost btn-icon btn-sm text-muted"><Icon d={I.edit} size={16} /></button>}
      {minh && <button type="button" aria-label="Thu hồi tin" title="Thu hồi" onClick={() => goi(post(`/noi-bo/messages/${m.id}/recall`))} className="btn btn-ghost btn-icon btn-sm text-muted"><Icon d={I.recall} size={16} /></button>}
    </div>
  );

  return (
    <div id={`tin-${m.id}`} className={`group flex max-w-full items-end gap-2 ${minh ? 'flex-row-reverse self-end' : 'self-start'} ${laDau ? 'mt-2' : ''}`}>
      {!minh && nhom && (laDau ? <AnhChat ten={m.senderName ?? '?'} anh={anh} className="size-8 text-xs" /> : <span className="w-8 shrink-0" />)}
      <div className={`flex min-w-0 max-w-[min(78vw,520px)] flex-col ${minh ? 'items-end' : 'items-start'}`}>
        {!minh && nhom && laDau && <span className="mb-0.5 ml-1 text-xs text-muted">{m.senderName}</span>}
        <div
          title={gioTin(m.createdAt)}
          // Điện thoại không rê chuột được: chạm vào tin thì hiện các nút thao tác.
          tabIndex={0}
          className={
            m.recalled
              ? 'rounded-2xl border border-dashed border-line px-3 py-2 text-sm italic text-muted'
              : `whitespace-pre-line break-words rounded-2xl px-3 py-2 text-sm leading-normal ${minh ? 'tin-nv rounded-br-md bg-brand-button text-white' : 'rounded-bl-md border border-line bg-surface text-ink'} ${m.pinnedAt ? 'ring-2 ring-brand/40' : ''}`
          }
        >
          {m.recalled ? (
            minh ? 'Bạn đã thu hồi một tin nhắn' : 'Tin nhắn đã được thu hồi'
          ) : (
            <>
              {m.replyTo && (
                <button type="button" onClick={() => document.getElementById(`tin-${m.replyTo!.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })} className={`mb-1.5 block w-full rounded-lg border-l-[3px] px-2 py-1 text-left text-xs ${minh ? 'border-white/80 bg-white/15' : 'border-brand bg-fill'}`}>
                  <span className="block font-semibold">{m.replyTo.senderName}</span>
                  <span className="line-clamp-2 opacity-90">{m.replyTo.recalled ? 'Tin đã thu hồi' : m.replyTo.text}</span>
                </button>
              )}
              {m.attachment && <div className={m.text ? 'mb-1.5' : ''}><DinhKem a={m.attachment} /></div>}
              {m.text && <ChuTin text={m.text} ten={ten} sang={minh} />}
            </>
          )}
        </div>
        {Object.keys(dem).length > 0 && (
          <div className="relative z-10 -mt-1.5 flex gap-1 rounded-full border border-line bg-surface px-1.5 text-sm shadow-sm" title={m.reactions.map((r) => `${r.name}: ${BIEU_CAM.find((b) => b.key === r.emoji)?.ten ?? r.emoji}`).join('\n')}>
            {Object.entries(dem).map(([e, ai]) => <span key={e}>{EMOJI[e as ReactionKey] ?? e}{ai.length > 1 ? <span className="ml-0.5 text-xs text-muted">{ai.length}</span> : null}</span>)}
          </div>
        )}
        <span className="mx-1 mt-0.5 text-[0.6875rem] text-muted">
          {gioTin(m.createdAt)}
          {m.editedAt && !m.recalled ? ' · Đã chỉnh sửa' : ''}
          {daXem}
        </span>
      </div>
      {nut}
    </div>
  );
}

/** Khung chat nội bộ (1-1 hoặc nhóm). */
export function NoiBoChat({ id, onBack, onOpen }: { id: string; onBack: () => void; onOpen: (id: string) => void }) {
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  const { noiBoTyping, sendNoiBoTyping, setNoiBoDangXem } = useRealtime();
  const [take, setTake] = useState(SO_TIN_MOI_LAN);
  const [around, setAround] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [timOpen, setTimOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<TinNoiBo | null>(null);
  const [editing, setEditing] = useState<TinNoiBo | null>(null);
  const [loi, setLoi] = useState('');

  const ct = useSWR<ChiTietNoiBo>(`/noi-bo/chats/${id}`, fetcher);
  const tinKey = around ? `/noi-bo/chats/${id}/messages?around=${around}` : `/noi-bo/chats/${id}/messages?take=${take}`;
  const tin = useSWR<TrangTin>(tinKey, fetcher, { keepPreviousData: true });
  const items = tin.data?.items ?? [];
  const cuon = useRef<HTMLDivElement>(null);
  const dinhDuoi = useRef(true);
  const soTinTruoc = useRef(0);

  useEffect(() => {
    setNoiBoDangXem(id);
    return () => setNoiBoDangXem(null);
  }, [id, setNoiBoDangXem]);

  // Có tin mới của người khác mà mình đang xem: đánh dấu đã đọc để người gửi thấy "Đã xem".
  const tinCuoi = items[items.length - 1];
  useEffect(() => {
    if (!tinCuoi || around) return;
    const doc = () => {
      if (!document.hidden) void post(`/noi-bo/chats/${id}/read`).catch(() => {});
    };
    doc();
    document.addEventListener('visibilitychange', doc);
    return () => document.removeEventListener('visibilitychange', doc);
  }, [id, tinCuoi?.id, around]);

  // Giữ ở cuối khi có tin mới; tải tin cũ thì giữ nguyên chỗ đang đọc.
  const caoTruoc = useRef(0);
  useEffect(() => {
    const el = cuon.current;
    if (!el) return;
    if (around) {
      document.getElementById(`tin-${around}`)?.scrollIntoView({ block: 'center' });
    } else if (items.length > soTinTruoc.current && soTinTruoc.current && el.scrollTop < 80 && items[items.length - 1]?.id === tinCuoi?.id && caoTruoc.current) {
      el.scrollTop = el.scrollHeight - caoTruoc.current;
    } else if (dinhDuoi.current) {
      el.scrollTop = el.scrollHeight;
    }
    soTinTruoc.current = items.length;
    caoTruoc.current = 0;
  }, [items, around, tinCuoi?.id]);

  const d = ct.data;
  const khongConTrong = ct.error instanceof ApiError && (ct.error.status === 404 || ct.error.status === 400);
  if (khongConTrong) {
    return (
      <div className="m-auto max-w-sm p-8 text-center">
        <p className="font-semibold">Bạn không còn trong hội thoại này</p>
        <p className="mt-1 text-sm text-muted">Có thể bạn đã rời nhóm, bị xoá khỏi nhóm hoặc nhóm đã giải tán.</p>
        <button type="button" className="btn btn-secondary mt-4" onClick={onBack}>Về danh sách</button>
      </div>
    );
  }

  const ten = d?.members.map((m) => m.fullName) ?? [];
  const nguoiKhac = d?.members.filter((m) => m.id !== me?.id) ?? [];
  const tinCuoiCuaToi = [...items].reverse().find((m) => m.senderId === me?.id && !m.recalled);
  const daXemCua = (m: TinNoiBo): ReactNode => {
    if (m.id !== tinCuoiCuaToi?.id || !d) return null;
    const xem = nguoiKhac.filter((x) => new Date(x.lastReadAt) >= new Date(m.createdAt));
    if (!d.isGroup) return xem.length ? <span className="font-medium text-green-ink"> · Đã xem</span> : ' · Đã gửi';
    return xem.length ? <span className="font-medium text-green-ink" title={xem.map((x) => x.fullName).join(', ')}> · {xem.length === nguoiKhac.length ? 'Mọi người đã xem' : `${xem.length} người đã xem`}</span> : ' · Đã gửi';
  };
  const ghim = d?.pinned[0];
  const dangSoan = noiBoTyping[id];
  const tt: ThaoTac = { onReply: (m) => { setEditing(null); setReplyTo(m); }, onEdit: (m) => { setReplyTo(null); setEditing(m); }, onLoi: setLoi };

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <section aria-label="Khung chat nội bộ" className="flex min-h-0 min-w-0 flex-1 flex-col bg-page">
        <div className="flex min-h-16 items-center gap-2 border-b border-line bg-surface px-3 py-2 sm:px-4">
          <button type="button" onClick={onBack} aria-label="Quay lại danh sách" className="btn btn-ghost btn-icon lg:hidden"><Icon d={I.back} size={22} /></button>
          {d ? <AnhChat ten={d.name} anh={d.avatarUrl} nhom={d.isGroup} className="size-10" /> : <span className="size-10 shrink-0 animate-pulse rounded-full bg-fill" />}
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-semibold">{d?.name ?? 'Đang tải...'}</div>
            <div className="truncate text-[0.8125rem] text-muted">
              {dangSoan ? <span className="text-brand-text">{d?.isGroup ? `${tenGoi(dangSoan)} đang soạn tin...` : 'Đang soạn tin...'}</span> : d ? (d.isGroup ? `${d.members.length} thành viên · Bạn là ${TEN_VAI_TRO[d.myRole].toLowerCase()}` : [d.other?.email, d.other?.position].filter(Boolean).join(' · ')) : ''}
            </div>
          </div>
          <button type="button" onClick={() => setTimOpen(!timOpen)} aria-label="Tìm tin nhắn trong hội thoại" aria-pressed={timOpen} title="Tìm tin nhắn" className={`btn btn-secondary btn-icon shrink-0 ${timOpen ? 'is-on' : ''}`}><Icon d={I.search} size={19} /></button>
          <button type="button" onClick={() => setInfoOpen(!infoOpen)} aria-label={infoOpen ? 'Đóng thông tin hội thoại' : 'Mở thông tin hội thoại'} aria-expanded={infoOpen} className={`btn btn-secondary btn-icon shrink-0 ${infoOpen ? 'is-on' : ''}`}><Icon d={I.info} size={20} /></button>
        </div>

        {ghim && (
          <div className="flex min-h-11 items-center gap-2 border-b border-line bg-brand-soft px-3 py-1.5 text-sm sm:px-4">
            <span className="shrink-0 text-brand-text"><Icon d={I.pin} size={16} /></span>
            <button type="button" onClick={() => setAround(ghim.id)} className="min-w-0 flex-1 truncate text-left">
              <strong>Tin đã ghim{d && d.pinned.length > 1 ? ` (${d.pinned.length})` : ''}: </strong>
              {ghim.senderName}: {ghim.text || ghim.attachment?.name}
            </button>
            <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => void post(`/noi-bo/messages/${ghim.id}/pin`, { pinned: false }).catch((e) => setLoi(loiCua(e)))}>Bỏ ghim</button>
          </div>
        )}

        {timOpen && <TimTrongChat id={id} onChon={(mid) => setAround(mid)} onClose={() => setTimOpen(false)} />}

        {around && (
          <div className="flex min-h-11 items-center justify-between gap-2 border-b border-line bg-surface px-4 py-1 text-sm">
            <span className="text-muted">Đang xem tin cũ</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setAround(null); dinhDuoi.current = true; }}>Về tin mới nhất</button>
          </div>
        )}

        <div
          ref={cuon}
          onScroll={(e) => {
            const el = e.currentTarget;
            dinhDuoi.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          }}
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-3 sm:px-5"
        >
          {tin.error && !tin.data ? (
            <div className="m-auto text-center text-sm text-muted">Không tải được tin nhắn. <button type="button" className="font-semibold text-brand-text underline" onClick={() => void tin.mutate()}>Thử lại</button></div>
          ) : !tin.data ? (
            <div className="m-auto text-sm text-muted">Đang tải tin nhắn...</div>
          ) : (
            <>
              {tin.data.hasMore && !around && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm self-center"
                  disabled={take >= 500}
                  onClick={() => {
                    caoTruoc.current = cuon.current?.scrollHeight ?? 0;
                    dinhDuoi.current = false;
                    setTake((t) => Math.min(500, t + SO_TIN_MOI_LAN));
                  }}
                >
                  {take >= 500 ? 'Dùng ô tìm để xem tin cũ hơn' : 'Xem tin cũ hơn'}
                </button>
              )}
              {!items.length && d && !d.isGroup && (
                <div className="m-auto max-w-xs text-center">
                  <AnhChat ten={d.name} anh={d.avatarUrl} className="mx-auto size-16 text-xl" />
                  <p className="mt-3 font-semibold">{d.name}</p>
                  <p className="mt-1 text-sm text-muted">Hai bạn chưa nhắn với nhau. Gửi lời chào nhé, không cần chờ chấp nhận.</p>
                </div>
              )}
              {items.map((m, i) => {
                const truoc = items[i - 1];
                const ngayMoi = !truoc || new Date(truoc.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                const laDau = ngayMoi || !truoc || truoc.system || truoc.senderId !== m.senderId || +new Date(m.createdAt) - +new Date(truoc.createdAt) > 5 * 60_000;
                return (
                  <Fragment key={m.id}>
                    {ngayMoi && <div className="my-2 self-center text-xs font-medium text-muted">{new Date(m.createdAt).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })}</div>}
                    <Tin m={m} minh={m.senderId === me?.id} nhom={!!d?.isGroup} laDau={laDau} ten={ten} anh={d?.members.find((x) => x.id === m.senderId)?.avatarUrl ?? null} daXem={daXemCua(m)} tt={tt} />
                  </Fragment>
                );
              })}
            </>
          )}
        </div>
        <div aria-live="polite" className="h-5 shrink-0 bg-page px-5 text-xs text-muted">{dangSoan ? `${dangSoan} đang soạn tin...` : ''}</div>
        {loi && (
          <div role="alert" className="flex items-center gap-2 border-t border-line bg-surface px-4 py-2 text-sm text-brand-text">
            <span className="flex-1">{loi}</span>
            <button type="button" aria-label="Đóng thông báo lỗi" className="btn btn-ghost btn-icon btn-sm" onClick={() => setLoi('')}><Icon d={I.x} size={16} /></button>
          </div>
        )}
        {d && (
          <KhungSoan
            key={id}
            chatId={id}
            nhom={d.isGroup}
            thanhVien={nguoiKhac.map((x) => ({ id: x.id, fullName: x.fullName, avatarUrl: x.avatarUrl }))}
            tenNguoiKia={d.isGroup ? null : d.name}
            replyTo={replyTo}
            clearReply={() => setReplyTo(null)}
            editing={editing}
            clearEdit={() => setEditing(null)}
            onTyping={() => sendNoiBoTyping(id)}
            onSent={() => {
              dinhDuoi.current = true;
              if (around) setAround(null);
              void tin.mutate();
            }}
          />
        )}
      </section>
      {infoOpen && d && <NoiBoInfo chat={d} meId={me?.id ?? ''} onClose={() => setInfoOpen(false)} onJump={(mid) => setAround(mid)} onOpen={onOpen} onLeft={onBack} />}
    </div>
  );
}

function TimTrongChat({ id, onChon, onClose }: { id: string; onChon: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [tu, setTu] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTu(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const { data, isLoading, error } = useSWR<{ id: string; text: string; senderName: string; createdAt: string }[]>(tu.length >= 2 ? `/noi-bo/chats/${id}/search?q=${encodeURIComponent(tu)}` : null, fetcher);
  return (
    <div className="border-b border-line bg-surface px-3 py-2 sm:px-4">
      <div className="flex items-center gap-2">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm chữ trong hội thoại này" aria-label="Tìm chữ trong hội thoại này" className="min-h-11 min-w-0 flex-1 rounded-lg border border-field bg-surface px-3 text-sm" />
        <button type="button" onClick={onClose} aria-label="Đóng tìm kiếm" className="btn btn-ghost btn-icon"><Icon d={I.x} /></button>
      </div>
      {tu.length >= 2 && (
        <ul className="mt-2 max-h-56 overflow-y-auto">
          {isLoading ? <li className="px-2 py-2 text-sm text-muted">Đang tìm...</li> : error ? <li className="px-2 py-2 text-sm text-brand-text">Không tìm được, bạn thử lại nhé.</li> : !data?.length ? <li className="px-2 py-2 text-sm text-muted">Không có tin nào chứa "{tu}".</li> : data.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onChon(r.id)} className="block min-h-11 w-full rounded-lg px-2 py-1.5 text-left hover:bg-fill">
                <span className="block text-xs text-muted">{r.senderName} · {gioTin(r.createdAt)}</span>
                <span className="block truncate text-sm">{r.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type ThanhVienGoiY = { id: string; fullName: string; avatarUrl: string | null };

function KhungSoan({
  chatId,
  nhom,
  thanhVien,
  tenNguoiKia,
  replyTo,
  clearReply,
  editing,
  clearEdit,
  onTyping,
  onSent,
}: {
  chatId: string;
  nhom: boolean;
  thanhVien: ThanhVienGoiY[];
  tenNguoiKia: string | null;
  replyTo: TinNoiBo | null;
  clearReply: () => void;
  editing: TinNoiBo | null;
  clearEdit: () => void;
  onTyping: () => void;
  onSent: () => void;
}) {
  const [chu, setChu] = useState('');
  // Vị trí con trỏ cần đặt sau khi chèn tên / emoji. Đặt ngay khi ô soạn cập nhật chữ (không chờ setTimeout),
  // để chữ gõ tiếp ngay sau đó không bị đẩy xuống cuối.
  const conTro = useRef<number | null>(null);
  useLayoutEffect(() => {
    const p = conTro.current;
    if (p === null) return;
    conTro.current = null;
    o.current?.focus();
    o.current?.setSelectionRange(p, p);
  }, [chu]);
  const [tep, setTep] = useState<File | null>(null);
  const [dangGui, setDangGui] = useState(false);
  const [loi, setLoi] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [goiY, setGoiY] = useState<{ tu: string; chon: number } | null>(null);
  const o = useRef<HTMLTextAreaElement>(null);
  const chonTep = useRef<HTMLInputElement>(null);
  const lanGo = useRef(0);

  useEffect(() => {
    if (editing) {
      setChu(editing.text);
      setTep(null);
      setTimeout(() => o.current?.focus(), 0);
    }
  }, [editing]);
  useEffect(() => {
    if (replyTo) o.current?.focus();
  }, [replyTo]);

  const dsGoiY = useMemo(() => {
    if (!goiY || !nhom) return [];
    const k = boDau(goiY.tu);
    return [{ id: NHAC_TAT_CA, fullName: CHU_TAT_CA, avatarUrl: null }, ...thanhVien].filter((t) => boDau(t.fullName).includes(k)).slice(0, 8);
  }, [goiY, nhom, thanhVien]);

  const capNhatGoiY = (v: string, viTri: number) => {
    if (!nhom) return;
    const m = v.slice(0, viTri).match(/(?:^|\s)@([^@\n]{0,30})$/);
    setGoiY(m ? { tu: m[1], chon: 0 } : null);
  };
  const chenTen = (t: ThanhVienGoiY) => {
    const el = o.current;
    const viTri = el?.selectionStart ?? chu.length;
    const truoc = chu.slice(0, viTri).replace(/@([^@\n]{0,30})$/, `@${t.fullName} `);
    const moi = truoc + chu.slice(viTri);
    setChu(moi);
    setGoiY(null);
    conTro.current = truoc.length;
  };
  const chenEmoji = (e: string) => {
    const el = o.current;
    const a = el?.selectionStart ?? chu.length;
    const b = el?.selectionEnd ?? chu.length;
    setChu(chu.slice(0, a) + e + chu.slice(b));
    conTro.current = a + e.length;
  };

  const gui = async () => {
    const text = chu.trim();
    if (dangGui || (!text && !tep)) return;
    setDangGui(true);
    setLoi('');
    try {
      if (editing) {
        await patch(`/noi-bo/messages/${editing.id}`, { text });
        clearEdit();
      } else if (tep) {
        const f = new FormData();
        f.append('file', tep);
        if (text) f.append('text', text);
        if (replyTo) f.append('replyToId', replyTo.id);
        await postForm(`/noi-bo/chats/${chatId}/messages/file`, f);
      } else {
        await post(`/noi-bo/chats/${chatId}/messages`, { text, ...(replyTo ? { replyToId: replyTo.id } : {}) });
      }
      setChu('');
      setTep(null);
      clearReply();
      onSent();
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setDangGui(false);
      setTimeout(() => o.current?.focus(), 0);
    }
  };

  const nhanTep = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|gif)$|^application\/pdf$/.test(f.type)) {
      setLoi('Chỉ gửi được ảnh JPG, PNG, WebP hoặc file PDF');
      return;
    }
    setLoi('');
    setTep(f);
  };

  return (
    <div className="relative shrink-0 border-t border-line bg-surface px-3 py-2 max-md:pb-[max(8px,env(safe-area-inset-bottom))] sm:px-4">
      {(replyTo || editing) && (
        <div className="mb-1.5 flex items-center gap-2 rounded-lg bg-fill px-3 py-1.5 text-sm">
          <span className="min-w-0 flex-1 truncate">
            {editing ? <><strong>Đang sửa tin</strong> · Esc để huỷ</> : <>Trả lời <strong>{replyTo!.senderName}</strong>: {replyTo!.text || replyTo!.attachment?.name}</>}
          </span>
          <button type="button" aria-label={editing ? 'Huỷ sửa' : 'Huỷ trả lời'} className="btn btn-ghost btn-icon btn-sm" onClick={() => { if (editing) { clearEdit(); setChu(''); } else clearReply(); }}><Icon d={I.x} size={16} /></button>
        </div>
      )}
      {tep && (
        <div className="mb-1.5 flex items-center gap-2 rounded-lg bg-fill px-3 py-1.5 text-sm">
          <Icon d={I.clip} size={16} />
          <span className="min-w-0 flex-1 truncate">{tep.name}</span>
          <button type="button" aria-label="Bỏ file" className="btn btn-ghost btn-icon btn-sm" onClick={() => setTep(null)}><Icon d={I.x} size={16} /></button>
        </div>
      )}
      {dsGoiY.length > 0 && (
        <ul role="listbox" aria-label="Nhắc tên" className="absolute bottom-full left-3 z-30 mb-1 w-[min(320px,calc(100%-24px))] overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-lg">
          {dsGoiY.map((t, i) => (
            <li key={t.id} role="option" aria-selected={i === goiY?.chon}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); chenTen(t); }} className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm ${i === goiY?.chon ? 'bg-fill' : 'hover:bg-fill'}`}>
                {t.id === NHAC_TAT_CA ? <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand font-bold text-white">@</span> : <AnhChat ten={t.fullName} anh={t.avatarUrl} className="size-8 text-xs" />}
                <span className="min-w-0 flex-1 truncate">{t.fullName}{t.id === NHAC_TAT_CA && <span className="text-xs text-muted"> · báo cả nhóm, kể cả người tắt thông báo</span>}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {emojiOpen && (
        <div className="absolute bottom-full left-3 z-30 mb-1 grid w-[min(320px,calc(100%-24px))] grid-cols-8 gap-0.5 rounded-xl border border-line bg-surface p-2 shadow-lg">
          {EMOJI_CHEN.map((e) => <button key={e} type="button" onClick={() => chenEmoji(e)} className="grid size-9 place-items-center rounded-lg text-xl hover:bg-fill" aria-label={`Chèn ${e}`}>{e}</button>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void gui(); }} className="flex items-end gap-1.5 rounded-xl border border-field bg-surface p-1.5 focus-within:border-brand">
        <button type="button" aria-label="Chèn biểu tượng cảm xúc" aria-expanded={emojiOpen} onClick={() => setEmojiOpen(!emojiOpen)} className={`btn btn-secondary btn-icon shrink-0 ${emojiOpen ? 'is-on' : ''}`}><Icon d={I.smile} size={20} /></button>
        {!editing && (
          <>
            <input ref={chonTep} type="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" hidden onChange={(e) => { nhanTep(e.target.files?.[0]); e.target.value = ''; }} />
            <button type="button" aria-label="Gửi ảnh hoặc PDF" title="Gửi ảnh hoặc PDF" onClick={() => chonTep.current?.click()} className="btn btn-secondary btn-icon shrink-0"><Icon d={I.clip} size={20} /></button>
          </>
        )}
        <textarea
          ref={o}
          rows={1}
          value={chu}
          maxLength={4000}
          aria-label="Tin nhắn nội bộ"
          placeholder={nhom ? 'Gõ @ để nhắc tên' : `Nhắn tin cho ${tenNguoiKia ? tenGoi(tenNguoiKia) : 'đồng nghiệp'}`}
          onChange={(e) => {
            setChu(e.target.value);
            capNhatGoiY(e.target.value, e.target.selectionStart);
            if (Date.now() - lanGo.current > 3000 && e.target.value.trim()) {
              lanGo.current = Date.now();
              onTyping();
            }
          }}
          onKeyDown={(e) => {
            if (dsGoiY.length && goiY) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const n = dsGoiY.length;
                setGoiY({ ...goiY, chon: (goiY.chon + (e.key === 'ArrowDown' ? 1 : n - 1)) % n });
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                chenTen(dsGoiY[goiY.chon] ?? dsGoiY[0]);
                return;
              }
              if (e.key === 'Escape') {
                setGoiY(null);
                return;
              }
            }
            if (e.key === 'Escape' && editing) {
              clearEdit();
              setChu('');
              return;
            }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
              e.preventDefault();
              void gui();
            }
          }}
          onPaste={(e) => {
            const f = Array.from(e.clipboardData.files)[0];
            if (f && !editing) {
              e.preventDefault();
              nhanTep(f);
            }
          }}
          onBlur={() => setTimeout(() => setGoiY(null), 150)}
          className="max-h-32 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-1 py-2.5 text-sm leading-normal outline-none"
        />
        <button type="submit" disabled={dangGui || (!chu.trim() && !tep)} className={primaryClass}>{dangGui ? 'Đang gửi...' : editing ? 'Lưu' : 'Gửi'}</button>
      </form>
      <ErrorText>{loi}</ErrorText>
    </div>
  );
}
