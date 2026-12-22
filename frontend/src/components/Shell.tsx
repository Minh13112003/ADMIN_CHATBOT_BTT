import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import useSWR from 'swr';
import { fetcher, patch, post } from '@/lib/api';
import { CHANNEL } from '@/lib/labels';
import { useRealtime, type Ping } from '@/lib/realtime';
import type { Channel, ConversationList, Me } from '@/lib/types';
import { AnhNhanVien } from './AnhNhanVien';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { BottomWalker, DotGio, PhaoBong, SeasonFall, SideMascot } from './Seasonal';
import { TrangTriChon } from './TrangTriChon';
import { useKhungNhin } from '@/lib/khung-nhin';
import { Dialog, Switch } from './ui';

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const NAV = [
  { href: '/inbox', label: 'Hội thoại', icon: <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /> },
  { href: '/deals', label: 'Đơn đặt tour', icon: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></> },
  { href: '/reminders', label: 'Lịch hẹn nhắc', icon: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18M8 15h8" /></> },
  { href: '/features', label: 'Tính năng & tiện ích', icon: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></> },
  // Kho sticker tạm ẩn khỏi menu (chủ dự án yêu cầu 2026-12-02), đường dẫn /stickers vẫn còn. Cần mở lại thì khôi phục dòng này:
  // { href: '/stickers', label: 'Kho sticker', admin: true, icon: <><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M8 14s1 3 4 3 4-3 4-3M8 8h1M15 8h1" /></> },
  { href: '/settings', label: 'Cài đặt hiển thị', icon: <><circle cx="12" cy="12" r="3" /><path d="M4 7h4M16 7h4M4 17h4M16 17h4" /></> },
  {
    href: '/stats',
    label: 'Thống kê',
    admin: true,
    dept: true,
    icon: (
      <>
        <path d="M5 20V11" />
        <path d="M12 20V4" />
        <path d="M19 20v-6" />
      </>
    ),
  },
  { href: '/channels', label: 'Kênh kết nối', admin: true, icon: <><circle cx="12" cy="12" r="2" /><circle cx="4" cy="5" r="2" /><circle cx="20" cy="5" r="2" /><circle cx="12" cy="21" r="2" /><path d="m6 6 5 5m7-5-5 5m-1 3v5" /></> },
  {
    href: '/accounts',
    label: 'Quản trị tài khoản',
    admin: true,
    dept: true,
    icon: (
      <>
        <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  },
  { href: '/customer-export', label: 'API khách hàng', admin: true, icon: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M7 7V5a5 5 0 0 1 10 0v2M12 12v4"/></> },
  { href: '/mobile-appearance', label: 'Giao diện Mobile', admin: true, icon: <><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M11 18h2" /></> },
  { href: '/vouchers', label: 'Voucher', admin: true, dept: true, icon: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" /><circle cx="7.5" cy="7.5" r="1.5" /></> },
  { href: '/tour-interest', label: 'Nhu cầu tour', admin: true, dept: true, icon: <><path d="M3 20h18" /><path d="M6 20V10M12 20V4M18 20v-8" /></> },
  { href: '/activity', label: 'Nhật ký & Khôi phục', admin: true, icon: <><path d="M12 8v4l3 2" /><circle cx="12" cy="12" r="9" /></> },
] as { href: string; label: string; icon: ReactNode; admin?: boolean; dept?: boolean }[];

type NavItem = (typeof NAV)[number];
const FEATURE_TITLES: Record<string, string> = {
  '/features/tour-library': 'Kho tài liệu tour',
  '/broadcast': 'Nội dung & Quảng cáo',
  '/facebook': 'Trang Facebook',
  '/templates': 'Thư viện trả lời',
};
const TK_MUC = [{ id: 'customers', label: 'Khách & Quan tâm' }, { id: 'tours', label: 'Tour' }, { id: 'sales', label: 'Hiệu suất sale' }, { id: 'revenue', label: 'Doanh thu đã chốt' }, { id: 'channels', label: 'Kênh & Chi phí AI' }, { id: 'digital', label: 'Nhu cầu tour' }];
/** Mục nào hiện với vai trò nào. Chỉ để dễ dùng, quyền thật do backend kiểm tra. */
function hienMuc(n: NavItem, role: Me['role']) {
  // Hiệu suất sale và Nhu cầu tour nằm trong menu con của Thống kê; riêng Digital không có Thống kê nên giữ mục Nhu cầu tour.
  if (n.href === '/tour-interest') return role === 'DIGITAL';
  if (role === 'ADMIN') return true;
  if (role === 'DIGITAL') return n.href === '/settings' || n.href === '/features';
  if (role === 'DEPT_ADMIN') return !n.admin || !!n.dept;
  return !n.admin;
}

function tenVaiTro(me: Me) {
  if (me.role === 'ADMIN') return 'Quản trị hệ thống';
  if (me.role === 'DEPT_ADMIN') return `Admin phòng${me.department?.name ? ` ${me.department.name}` : ''}`;
  if (me.role === 'DIGITAL') return 'Digital (chỉ xem)';
  return 'Nhân viên tư vấn';
}

function noiDungPing(p: Ping) {
  const kenh = p.channel ? ` (${CHANNEL[p.channel as Channel]?.label ?? p.channel})` : '';
  const chia = p.assignee ? `Hệ thống chia cho ${p.assignee}.` : 'Chưa có ai đang trực.';
  switch (p.kind) {
    case 'BOOKING':
      return `${p.name}${kenh} vừa đặt tour qua bttAI, cần gọi xác nhận. ${chia}`;
    case 'SUPPORT':
      return `${p.by} vừa nhắn hỗ trợ khách ${p.name} của bạn.`;
    case 'HANDOVER':
      return `${p.by} chuyển khách ${p.name} cho bạn.`;
    case 'NOIBO':
      if (p.mentioned) return `${p.by} nhắc đến bạn trong ${p.isGroup ? `nhóm ${p.name}` : 'chat nội bộ'}: ${p.note ?? ''}`;
      return `${p.by} nhắn ${p.isGroup ? `trong nhóm ${p.name}` : 'cho bạn'}: ${p.note ?? ''}`;
    case 'FOLLOWUP':
      return `Đến hẹn với khách ${p.name}${p.note ? `: ${p.note}` : ''}.`;
    default:
      return `${p.name}${kenh} vừa yêu cầu gặp nhân viên. ${chia}`;
  }
}

export function Shell({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { data: me, mutate: mutateMe } = useSWR<Me>('/auth/me', fetcher);
  const { data: contacts } = useSWR<ConversationList>(me ? '/conversations?status=CONTACT' : null, fetcher);
  const { ping, clearPing, connected } = useRealtime();
  const [menu, setMenu] = useState<'bell' | 'me' | null>(null);
  const vungChuong = useRef<HTMLDivElement>(null);
  const vungToi = useRef<HTMLDivElement>(null);
  // Bấm ra ngoài hộp thông báo / hộp tài khoản (hoặc nhấn Esc) thì đóng hộp.
  useEffect(() => {
    if (!menu) return;
    const vung = menu === 'bell' ? vungChuong : vungToi;
    const bam = (e: PointerEvent) => { if (vung.current && !vung.current.contains(e.target as Node)) setMenu(null); };
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    document.addEventListener('pointerdown', bam);
    document.addEventListener('keydown', phim);
    return () => { document.removeEventListener('pointerdown', bam); document.removeEventListener('keydown', phim); };
  }, [menu]);
  const [doiMk, setDoiMk] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tkMo, setTkMo] = useState(true);
  const tkView = ((v) => (v === 'overview' ? 'customers' : v))(new URLSearchParams(search).get('view') ?? 'customers');
  const [thu, setThu] = useState(() => { try { return localStorage.getItem('btt-sidebar') === '1'; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem('btt-sidebar', thu ? '1' : '0'); } catch { /* bỏ qua */ } }, [thu]);
  useKhungNhin();

  const soLienHe = contacts?.counts.CONTACT ?? contacts?.items.length ?? 0;
  const soCho = soLienHe + (contacts?.counts.UNREAD ?? 0);

  const moHoiThoai = (id: string) => {
    setMenu(null);
    clearPing(id);
    navigate(`/inbox?c=${id}`);
  };

  const moNoiBo = (id: string) => {
    clearPing(id);
    navigate(`/inbox?tab=noibo&n=${id}`);
  };

  const dangXuat = async () => {
    await post('/auth/logout');
    window.location.href = '/login';
  };

  if (!me) return <p className="p-6 text-sm text-muted">Đang tải...</p>;
  const dsNav = NAV.filter((n) => hienMuc(n, me.role));
  const featureTitle = FEATURE_TITLES[pathname];
  const navActive = (href: string) =>
    pathname.startsWith(href) || (href === '/features' && Boolean(featureTitle));
  const tabDuoi = dsNav.filter((n) => !n.admin).slice(0, 4);

  return (
    <div className="workspace fixed inset-0 flex min-w-0 flex-col overflow-hidden md:flex-row">
      <div className="relative z-30 hidden h-full shrink-0 md:block">
        <aside className={`app-side flex h-full flex-col overflow-hidden border-r border-line bg-surface transition-[width] duration-200 ${thu ? 'w-[68px]' : 'w-[232px]'}`}>
          <Link to="/inbox" title="BenThanh Tourist" className={`flex h-16 shrink-0 items-center border-b border-line-soft ${thu ? 'justify-center px-0' : 'px-5'}`}>
            {thu ? (
              <img src="/logo.png" alt="BenThanh Tourist" width="32" height="32" className="size-8 shrink-0 object-contain" />
            ) : (
              <>
                {/* Logo đầy đủ (chữ BenThanh Tourist, journey to your heart): chữ đen cho nền sáng, chữ trắng cho nền tối. */}
                <img src="/logo-full-light.png" alt="BenThanh Tourist" width="122" height="44" className="logo-sang h-12 w-auto object-contain" />
                <img src="/logo-full-dark.png" alt="BenThanh Tourist" width="122" height="44" className="logo-toi h-12 w-auto object-contain" />
              </>
            )}
          </Link>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-2">
          {[{ caption: 'Làm việc', label: 'Điều hướng', items: dsNav.filter((n) => !n.admin) }, ...(dsNav.some((n) => n.admin) ? [{ caption: me.role === 'ADMIN' ? 'Quản trị' : me.role === 'DEPT_ADMIN' ? 'Quản trị phòng' : 'Báo cáo', label: 'Quản trị', items: dsNav.filter((n) => n.admin) }] : [])].map((group) => (
            <div key={group.caption} className="px-2.5 pt-3">
              {thu ? <div className="mb-2 h-px bg-line-soft" /> : <p className="px-3 pb-1.5 text-[0.6875rem] font-semibold text-muted">{group.caption}</p>}
              <nav aria-label={group.label} className="space-y-0.5">
                {group.items.map((n) => {
                  const laTk = n.href === '/stats' && !thu;
                  const tkDangMo = laTk && pathname.startsWith('/stats') && tkMo;
                  return (
                    <div key={n.href}>
                      <Link
                    to={n.href}
                    onClick={laTk && pathname.startsWith('/stats') ? () => setTkMo(!tkMo) : laTk ? () => setTkMo(true) : undefined}
                    aria-expanded={laTk ? tkDangMo : undefined}
                    title={thu ? n.label : undefined}
                    aria-current={navActive(n.href) ? 'page' : undefined}
                    className={`${navActive(n.href) && !thu ? 'muc-chon ' : ''}relative flex h-10 items-center gap-2.5 whitespace-nowrap rounded-md text-[0.8125rem] font-medium text-body transition-colors hover:bg-fill hover:text-ink aria-[current=page]:bg-brand-soft aria-[current=page]:font-semibold aria-[current=page]:text-brand-text ${thu ? 'justify-center px-0' : 'px-3'}`}
                  >
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" className="shrink-0" {...stroke}>
                      {n.icon}
                    </svg>
                    {!thu && <span className="flex-1">{n.label}</span>}
                    {laTk && (
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" className={`shrink-0 transition-transform ${tkDangMo ? 'rotate-180' : ''}`} {...stroke}><path d="m6 9 6 6 6-6" /></svg>
                    )}
                    {n.href === '/inbox' && soCho > 0 && (
                      <span className={`flex h-[19px] min-w-[20px] items-center justify-center rounded-full bg-brand-button px-1.5 text-[0.6875rem] font-bold text-white ${thu ? 'absolute right-0.5 top-0.5' : ''}`}>{soCho}</span>
                    )}
                    {navActive(n.href) && !thu && <TrangTriChon />}
                  </Link>
                      {tkDangMo && (
                        <div className="ml-[22px] mt-1 space-y-0.5 border-l border-line-soft pl-2">
                          {TK_MUC.map((m) => (
                            <Link key={m.id} to={`/stats?view=${m.id}`} aria-current={tkView === m.id ? 'page' : undefined} className="flex h-8 items-center rounded-lg px-3 text-[0.8125rem] font-medium text-body hover:bg-fill aria-[current=page]:bg-brand-soft aria-[current=page]:font-semibold aria-[current=page]:text-brand-text">
                              {m.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </nav>
            </div>
          ))}
          </div>
          {!thu && <SideMascot />}
        </aside>
        <button
          type="button"
          onClick={() => setThu(!thu)}
          aria-label={thu ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
          aria-expanded={!thu}
          className="absolute -right-3 top-1/2 z-10 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-muted hover:text-ink"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={thu ? 'rotate-180' : ''}>
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="workspace-header min-h-16 relative z-20 flex items-center gap-2 border-b border-line bg-surface px-4 py-2 md:px-6">
          <div className="min-w-0 flex-1">
            {featureTitle && (
              <Link to="/features" className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-brand-text hover:underline">
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" className="shrink-0" {...stroke}>
                  <path d="m12 5-7 7 7 7M5 12h14" />
                </svg>
                Quay lại Tính năng &amp; tiện ích
              </Link>
            )}
            <div className="text-base font-semibold md:text-xl">
              {featureTitle ?? NAV.find((n) => pathname.startsWith(n.href))?.label ?? (pathname === '/customers' ? 'Khách hàng' : 'BenThanh Tourist')}
            </div>
            {!connected && <p className="text-xs text-brand-text">Mất kết nối tức thời, tin mới có thể đến chậm</p>}
          </div>

          <div ref={vungChuong} className="relative">
            <button
              type="button"
              onClick={() => setMenu(menu === 'bell' ? null : 'bell')}
              aria-label={`Thông báo, ${soLienHe} khách đang chờ nhân viên`}
              aria-expanded={menu === 'bell'}
              className="relative flex size-11 items-center justify-center rounded-full border border-line hover:border-brand hover:bg-brand-faint"
            >
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...stroke}>
                <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9" />
                <path d="M10 20a2 2 0 0 0 4 0" />
              </svg>
              {soLienHe > 0 && (
                <span className="absolute right-0 top-0.5 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-brand-button px-1 text-[0.6875rem] font-bold text-white">
                  {soLienHe}
                </span>
              )}
            </button>
            {menu === 'bell' && (
              <div className="fixed right-4 top-20 w-80 max-w-[calc(100vw-32px)] sm:absolute sm:right-0 sm:top-12 rounded-2xl border border-line bg-surface shadow-sm p-2 shadow-xl">
                <div className="px-2 py-1.5 text-sm font-semibold">Khách đang chờ nhân viên</div>
                {contacts?.items.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => moHoiThoai(c.id)}
                    className="block min-h-12 w-full rounded-lg px-2 py-1.5 text-left hover:bg-page"
                  >
                    <div className="text-sm font-semibold">{c.customer.name}</div>
                    <div className="text-xs text-muted">
                      {CHANNEL[c.channel].label} · Phụ trách: {c.assignee?.fullName ?? 'Chưa có'}
                    </div>
                  </button>
                ))}
                {soLienHe === 0 && <p className="px-2 py-2.5 text-[0.8125rem] text-muted">Chưa có khách nào đang chờ.</p>}
              </div>
            )}
          </div>

          <div ref={vungToi} className="relative">
            <button
              type="button"
              onClick={() => setMenu(menu === 'me' ? null : 'me')}
              aria-label={`Thông tin nhân viên ${me.fullName}`}
              aria-expanded={menu === 'me'}
              className="flex size-11 items-center justify-center overflow-hidden rounded-full bg-strong font-semibold text-on-strong"
            >
              <AnhNhanVien ten={me.fullName} anh={me.avatarUrl} className="size-11 rounded-full" />
            </button>
            {menu === 'me' && (
              <div className="fixed right-4 top-20 w-[340px] max-w-[calc(100vw-32px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-xl sm:absolute sm:right-0 sm:top-12">
                <div className="flex items-center gap-3 border-b border-line-soft bg-brand-soft/60 p-4">
                  <AnhNhanVien ten={me.fullName} anh={me.avatarUrl} className="size-12 shrink-0 rounded-full bg-strong text-lg font-bold text-on-strong" />
                  <div className="min-w-0">
                    <div className="truncate text-base font-bold">{me.fullName}</div>
                    <div className="truncate text-sm text-muted">{me.email}</div>
                    <span className="mt-1 inline-block rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-brand-text">{tenVaiTro(me)}</span>
                  </div>
                </div>
                <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2 p-4 text-sm">
                  <dt className="text-muted">Phòng ban</dt>
                  <dd className="font-medium">{me.department?.name ?? (me.role === 'ADMIN' ? 'Toàn công ty' : 'Chưa gán')}</dd>
                  <dt className="text-muted">Mã nhân viên</dt>
                  <dd className="font-medium">{me.employeeCode ?? <span className="text-muted">Chưa có</span>}</dd>
                  <dt className="text-muted">Chức vụ</dt>
                  <dd className="font-medium">{me.position ?? <span className="text-muted">Chưa có</span>}</dd>
                  {me.role !== 'DIGITAL' && (
                    <>
                      <dt className="text-muted">Đang giữ</dt>
                      <dd className="font-medium" title="Khách Liên hệ và Chờ xử lý bạn đang phụ trách">{me.load} khách cần xử lý</dd>
                    </>
                  )}
                </dl>
                {me.role === 'SALE' && (
                  <div className="mx-4 mb-3 flex items-center gap-2.5 rounded-xl bg-fill px-3 py-2.5">
                    <span className="flex-1 text-sm">
                      <strong className="block font-semibold">{me.onDuty ? 'Đang trực' : 'Đang nghỉ'}</strong>
                      <small className="text-xs text-muted">{me.onDuty ? 'Đang nhận khách tự động' : 'Không nhận khách mới'}</small>
                    </span>
                    <Switch
                      checked={me.onDuty}
                      label="Đang trực"
                      onChange={async (v) => {
                        await patch('/users/me/duty', { onDuty: v });
                        await mutateMe();
                      }}
                    />
                  </div>
                )}
                <div className="flex flex-col border-t border-line-soft p-2 [&>*]:flex [&>*]:min-h-11 [&>*]:items-center [&>*]:gap-3 [&>*]:rounded-lg [&>*]:px-3 [&>*]:text-left [&>*]:text-sm [&>*]:font-medium [&>*:hover]:bg-fill">
                  <Link to="/profile" onClick={() => setMenu(null)}>
                    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" {...stroke}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
                    Trang cá nhân
                  </Link>
                  <Link to="/settings" onClick={() => setMenu(null)}>
                    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" {...stroke}><circle cx="12" cy="12" r="3" /><path d="M4 7h4M16 7h4M4 17h4M16 17h4" /></svg>
                    Cài đặt hiển thị
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMenu(null);
                      setDoiMk(true);
                    }}
                  >
                    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" {...stroke}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
                    Đổi mật khẩu
                  </button>
                  <button type="button" onClick={dangXuat} className="text-brand-text">
                    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" {...stroke}><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" /></svg>
                    Đăng xuất
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {ping && (
          <div role="status" className="flex flex-wrap items-center gap-3 bg-brand-button px-4 py-2 text-white">
            <span className="min-w-60 flex-1 font-medium">{noiDungPing(ping)}</span>
            <button type="button" onClick={() => (ping.kind === 'NOIBO' ? moNoiBo(ping.id) : moHoiThoai(ping.id))} className="btn btn-secondary">
              Mở ngay
            </button>
            <button type="button" onClick={() => clearPing()} aria-label="Đóng thông báo" className="btn btn-ghost btn-sm border-current text-current">
              Đóng
            </button>
          </div>
        )}

        <div id="workspace-content" className="min-h-0 min-w-0 flex-1 overflow-auto">
          {children}
        </div>
      </div>
      <nav aria-label="Điều hướng điện thoại" className="z-25 flex h-[calc(56px+env(safe-area-inset-bottom))] shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden [&>a]:relative [&>a]:flex [&>a]:min-h-14 [&>a]:min-w-0 [&>a]:flex-1 [&>a]:flex-col [&>a]:items-center [&>a]:justify-center [&>a]:gap-px [&>a]:text-[0.6875rem] [&>a]:font-medium [&>a]:text-muted [&>button]:relative [&>button]:flex [&>button]:min-h-14 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:flex-col [&>button]:items-center [&>button]:justify-center [&>button]:gap-px [&>button]:text-[0.6875rem] [&>button]:font-medium [&>button]:text-muted [&>a[aria-current=page]]:text-brand-text [&_i]:absolute [&_i]:right-[20%] [&_i]:top-px [&_i]:grid [&_i]:h-[17px] [&_i]:min-w-[17px] [&_i]:place-items-center [&_i]:rounded-lg [&_i]:bg-brand-button [&_i]:text-[0.6rem] [&_i]:not-italic [&_i]:text-white md:hidden hover:bg-brand-dark">{tabDuoi.map((n) => <Link key={n.href} to={n.href} aria-current={navActive(n.href) ? 'page' : undefined}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" {...stroke}>{n.icon}</svg><span>{n.href === '/deals' ? 'Đơn tour' : n.href === '/reminders' ? 'Hẹn' : n.label}</span>{n.href === '/inbox' && soCho > 0 && <i>{soCho}</i>}</Link>)}<button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" {...stroke}><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg><span>Thêm</span></button></nav>
      {moreOpen && <Dialog title="Thêm" variant="drawer" onClose={() => setMoreOpen(false)}><nav aria-label="Mục khác" className="flex flex-col gap-0.5">{dsNav.filter((n) => !tabDuoi.includes(n)).map((n) => <Link key={n.href} to={n.href} onClick={() => setMoreOpen(false)} aria-current={navActive(n.href) ? 'page' : undefined} className="flex min-h-11 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-[0.8125rem] font-medium text-body hover:bg-fill aria-[current=page]:bg-brand-soft aria-[current=page]:font-semibold aria-[current=page]:text-brand-text aria-[current=page]:shadow-[inset_3px_0_var(--color-brand)] [&_svg]:shrink-0"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" {...stroke}>{n.icon}</svg><span>{n.label}</span></Link>)}</nav></Dialog>}
      {doiMk && <ChangePasswordDialog onClose={() => setDoiMk(false)} />}
      <SeasonFall />
      <PhaoBong />
      <DotGio />
      <BottomWalker />
    </div>
  );
}
