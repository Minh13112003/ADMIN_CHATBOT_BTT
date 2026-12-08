import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { AnhNhanVien } from '../AnhNhanVien';
import { fetcher, loiCua, post } from '@/lib/api';
import { thoiGianTruoc } from '@/lib/labels';
import { laEmail, tenGoi, type ChatNoiBo, type NguoiTimThay } from '@/lib/noibo';
import { useRealtime } from '@/lib/realtime';
import type { Me } from '@/lib/types';

/** Ảnh tròn của hội thoại: ảnh nhân viên (1-1), ảnh nhóm, hoặc chữ cái đầu. */
export function AnhChat({ ten, anh, nhom, className = 'size-11' }: { ten: string; anh: string | null; nhom?: boolean; className?: string }) {
  return <AnhNhanVien ten={ten} anh={anh} className={`${className} shrink-0 rounded-full font-semibold ${nhom ? 'bg-brand-soft text-brand-text' : 'bg-neutral-soft text-ink'}`} />;
}

const IconTat = () => (
  <svg aria-label="Đã tắt thông báo" role="img" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6" /></svg>
);

/**
 * Danh sách chat nội bộ. Người chưa từng nhắn chỉ hiện khi gõ ĐÚNG Gmail (không dò được danh sách Gmail công ty).
 * Không có nút Nhắn mới, không ghim hội thoại (chủ dự án chốt 2026-12-08).
 */
export function NoiBoList({ selected, onSelect }: { selected: string | null; onSelect: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [tu, setTu] = useState('');
  const [dangMo, setDangMo] = useState(false);
  const [loi, setLoi] = useState('');
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  const { noiBoTyping } = useRealtime();
  useEffect(() => {
    const t = setTimeout(() => setTu(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, isLoading, mutate } = useSWR<ChatNoiBo[]>(tu ? `/noi-bo/chats?q=${encodeURIComponent(tu)}` : '/noi-bo/chats', fetcher, { keepPreviousData: true, refreshInterval: 120_000 });
  const email = laEmail(tu) ? tu.toLowerCase() : null;
  const nguoi = useSWR<NguoiTimThay | null>(email ? `/noi-bo/users/find?email=${encodeURIComponent(email)}` : null, fetcher);
  const ds = data ?? [];
  const nguoiMoi = email && nguoi.data && !ds.some((c) => c.other?.id === nguoi.data!.id) ? nguoi.data : null;

  const moNguoi = async (id: string) => {
    setDangMo(true);
    setLoi('');
    try {
      const r = await post<{ id: string }>('/noi-bo/direct', { userId: id });
      setQ('');
      onSelect(r.id);
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setDangMo(false);
    }
  };

  const hang = (c: ChatNoiBo) => {
    const dangSoan = noiBoTyping[c.id];
    const lm = c.lastMessage;
    const ai = !lm || lm.system ? '' : lm.senderId === me?.id ? 'Bạn: ' : c.isGroup && lm.senderName ? `${tenGoi(lm.senderName)}: ` : '';
    const xem = dangSoan ? `${c.isGroup ? tenGoi(dangSoan) + ' ' : ''}đang soạn tin...` : lm ? (lm.recalled ? `${ai}Đã thu hồi một tin` : `${ai}${lm.text}`) : 'Chưa có tin nhắn';
    const chon = selected === c.id;
    return (
      <li key={c.id}>
        <button
          type="button"
          onClick={() => onSelect(c.id)}
          aria-current={chon ? 'true' : undefined}
          className={`flex min-h-16 w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${chon ? 'bg-[var(--color-row-on)] ring-1 ring-[var(--color-row-on-line)]' : 'hover:bg-fill'}`}
        >
          <AnhChat ten={c.name} anh={c.avatarUrl} nhom={c.isGroup} />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className={`truncate text-sm ${c.unread ? 'font-bold' : 'font-semibold'}`}>{c.name}</span>
              <span className="shrink-0 text-xs text-muted">{thoiGianTruoc(c.lastMessageAt)}</span>
            </span>
            <span className="mt-0.5 flex items-center gap-1.5">
              <span className={`min-w-0 flex-1 truncate text-[0.8125rem] ${dangSoan ? 'text-brand-text' : c.unread ? 'font-semibold text-ink' : 'text-muted'}`}>{xem}</span>
              {c.muted && <span className="shrink-0 text-muted"><IconTat /></span>}
              {c.mentioned && c.unread > 0 && <span className="shrink-0 rounded-full bg-brand px-1.5 text-[0.6875rem] font-bold text-white" title="Có người nhắc đến bạn">@</span>}
              {c.unread > 0 && <span className={`shrink-0 rounded-full px-1.5 text-[0.6875rem] font-bold ${c.muted ? 'bg-line text-ink' : 'bg-brand text-white'}`}>{c.unread > 99 ? '99+' : c.unread}</span>}
            </span>
          </span>
        </button>
      </li>
    );
  };

  const nguoiDs = ds.filter((c) => !c.isGroup);
  const nhomDs = ds.filter((c) => c.isGroup);

  return (
    <section aria-label="Chat nội bộ" className="flex min-h-0 flex-1 flex-col bg-surface">
      <div className="border-b border-line px-4 pb-3 pt-3">
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-field bg-surface px-3 focus-within:border-brand">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, nhóm hoặc Gmail đồng nghiệp" aria-label="Tìm tên, nhóm hoặc Gmail đồng nghiệp" className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" autoComplete="off" />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Xoá tìm kiếm" className="btn btn-ghost btn-icon btn-sm -mr-1 shrink-0">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M6 18 18 6" /></svg>
            </button>
          )}
        </label>
        {loi && <p role="alert" className="mt-2 text-sm text-brand-text">{loi}</p>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {error && !data ? (
          <div className="m-2 rounded-xl bg-fill p-4 text-sm text-muted">
            Không tải được chat nội bộ. <button type="button" className="font-semibold text-brand-text underline" onClick={() => void mutate()}>Thử lại</button>
          </div>
        ) : isLoading && !data ? (
          <ul aria-label="Đang tải" className="flex flex-col gap-2 p-2">{[0, 1, 2, 3].map((i) => <li key={i} className="h-14 animate-pulse rounded-xl bg-fill" />)}</ul>
        ) : tu ? (
          <>
            {nguoiMoi && (
              <>
                <h3 className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Đồng nghiệp</h3>
                <button type="button" disabled={dangMo} onClick={() => void moNguoi(nguoiMoi.id)} className="flex min-h-16 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-fill">
                  <AnhChat ten={nguoiMoi.fullName} anh={nguoiMoi.avatarUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{nguoiMoi.fullName}</span>
                    <span className="block truncate text-[0.8125rem] text-muted">{[nguoiMoi.email, nguoiMoi.position].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-brand-text">{dangMo ? 'Đang mở...' : 'Nhắn tin'}</span>
                </button>
              </>
            )}
            {nguoiDs.length > 0 && <h3 className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Người</h3>}
            <ul>{nguoiDs.map(hang)}</ul>
            {nhomDs.length > 0 && <h3 className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Nhóm</h3>}
            <ul>{nhomDs.map(hang)}</ul>
            {!nguoiMoi && !ds.length && (
              <p className="m-2 rounded-xl bg-fill p-4 text-sm text-muted">
                {email ? (nguoi.isLoading ? 'Đang tìm...' : 'Không thấy đồng nghiệp nào có Gmail này.') : tu.includes('@') ? 'Gõ đủ và đúng Gmail của đồng nghiệp để tìm, ví dụ ten.ho@gmail.com.' : 'Không có hội thoại nào khớp. Muốn nhắn người mới thì gõ đủ Gmail của họ.'}
              </p>
            )}
          </>
        ) : ds.length ? (
          <ul>{ds.map(hang)}</ul>
        ) : (
          <div className="m-2 rounded-xl bg-fill p-4 text-sm text-muted">
            <p className="font-semibold text-ink">Chưa có tin nhắn nội bộ</p>
            <p className="mt-1">Gõ đúng Gmail của đồng nghiệp vào ô tìm kiếm, bấm vào người đó để bắt đầu nhắn. Muốn tạo nhóm thì mở chat với một người rồi bấm nút thông tin.</p>
          </div>
        )}
      </div>
    </section>
  );
}
