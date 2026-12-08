import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import useSWR from 'swr';
import { ChatPane } from '@/components/inbox/ChatPane';
import { NoiBoChat } from '@/components/noibo/NoiBoChat';
import { NoiBoList } from '@/components/noibo/NoiBoList';
import { fetcher } from '@/lib/api';
import type { ChatNoiBo } from '@/lib/noibo';
import type { Me } from '@/lib/types';
import { ConversationList } from '@/components/inbox/ConversationList';

type Tab = 'khach' | 'noibo';

export default function InboxPage() {
  const [params, setParams] = useSearchParams();
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  const tuUrl = params.get('c');
  const tab: Tab = params.get('tab') === 'noibo' ? 'noibo' : 'khach';
  const noiBo = params.get('n');
  const [selected, setSelected] = useState<string | null>(tuUrl);
  // Số tin nội bộ chưa đọc hiện trên tab (kể cả khi đang ở tab Khách). Digital không dùng chat nội bộ.
  const { data: dsNoiBo } = useSWR<ChatNoiBo[]>(me && me.role !== 'DIGITAL' ? '/noi-bo/chats' : null, fetcher, { refreshInterval: 120_000 });
  const chuaDoc = dsNoiBo?.reduce((a, c) => a + (c.muted && !c.mentioned ? 0 : c.unread), 0) ?? 0;

  useEffect(() => {
    setSelected(tuUrl);
  }, [tuUrl]);
  const selectConversation = (id: string | null) => {
    setSelected(id);
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set('c', id);
      else next.delete('c');
      return next;
    }, { replace: true });
  };
  const doiTab = (t: Tab) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (t === 'noibo') next.set('tab', 'noibo');
      else next.delete('tab');
      return next;
    }, { replace: true });
  };
  const moNoiBo = (id: string | null) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('tab', 'noibo');
      if (id) next.set('n', id);
      else next.delete('n');
      return next;
    }, { replace: true });
  };

  // Digital chỉ xem một hội thoại được mở từ báo cáo nhu cầu tour, không có danh sách hộp thư.
  if (me?.role === 'DIGITAL' && selected) return <div className="flex h-full min-h-0"><ChatPane key={selected} id={selected} onBack={() => window.close()} /></div>;

  const dangMo = tab === 'noibo' ? noiBo : selected;
  const tabs = (
    <div role="tablist" aria-label="Loại hội thoại" className="grid shrink-0 grid-cols-2 gap-1 border-b border-r border-line bg-surface p-2">
      {(
        [
          ['khach', 'Khách'],
          ['noibo', 'Nội bộ'],
        ] as const
      ).map(([k, ten]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={tab === k}
          onClick={() => doiTab(k)}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold ${tab === k ? 'bg-brand-soft text-brand-text' : 'text-muted hover:bg-fill hover:text-ink'}`}
        >
          {ten}
          {k === 'noibo' && chuaDoc > 0 && <span className="rounded-full bg-brand px-1.5 text-[0.6875rem] font-bold text-white">{chuaDoc > 99 ? '99+' : chuaDoc}</span>}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      <div className={`min-h-0 min-w-0 flex-col lg:flex lg:w-[380px] lg:flex-none lg:shrink-0 ${dangMo ? 'hidden' : 'flex flex-1'}`}>
        {me?.role !== 'DIGITAL' && tabs}
        {tab === 'noibo' ? <div className="flex min-h-0 flex-1 flex-col border-r border-line"><NoiBoList selected={noiBo} onSelect={moNoiBo} /></div> : <ConversationList selected={selected} onSelect={selectConversation} />}
      </div>
      <div className={`khung-chat min-h-0 min-w-0 flex-1 ${dangMo ? 'flex' : 'hidden lg:flex'}`}>
        {tab === 'noibo' ? (
          noiBo ? (
            <NoiBoChat key={noiBo} id={noiBo} onBack={() => moNoiBo(null)} onOpen={moNoiBo} />
          ) : (
            <div className="m-auto max-w-sm p-8 text-center">
              <span className="inline-grid size-[88px] place-items-center rounded-[26px] border border-line bg-surface text-brand-text shadow-[0_10px_28px_#00000005]">
                <svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
                </svg>
              </span>
              <h2 className="mt-6 text-xl font-semibold">Chat nội bộ</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">Chọn một hội thoại, hoặc gõ đúng Gmail của đồng nghiệp ở ô tìm kiếm để bắt đầu nhắn.</p>
            </div>
          )
        ) : selected ? (
          <ChatPane key={selected} id={selected} onBack={() => selectConversation(null)} />
        ) : (
          <div className="m-auto max-w-sm p-8 text-center">
            <span className="inline-grid size-[88px] place-items-center rounded-[26px] border border-line bg-surface shadow-sm text-brand-text shadow-[0_10px_28px_#00000005]">
              <svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM7 8h10M7 12h6" />
              </svg>
            </span>
            <h2 className="mt-6 text-xl font-semibold">Bắt đầu một cuộc trò chuyện</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">Chọn khách hàng trong hộp thư để xem lịch sử, tư vấn và theo dõi hành trình đặt tour.</p>
          </div>
        )}
      </div>
    </div>
  );
}
