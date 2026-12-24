import { useEffect, useState } from 'react';
import { Segmented, Switch } from '@/components/ui';
import useSWR from 'swr';
import { Link } from 'react-router';
import { fetcher, patch, post } from '@/lib/api';
import type { Me } from '@/lib/types';
import { playChime, readNotify, saveNotify } from '@/lib/notify';
import { applyTheme, DEFAULT_THEME, hexSangRgb, laMaMau, readTheme, rgbSangHex, saveTheme, tuongPhanVoiTrang, type Accent, type ButtonStyle, type Season, type ThemeSettings } from '@/lib/theme';
import { DeXuan, Penguin, Squirrel } from '@/components/Seasonal';

const ACCENTS: { key: Exclude<Accent, 'custom'>; label: string; color: string }[] = [
  { key: 'red', label: 'Đỏ BenThanh', color: '#d0021b' },
  { key: 'blue', label: 'Xanh dương', color: '#185abc' },
  { key: 'green', label: 'Xanh lá', color: '#14784d' },
  { key: 'purple', label: 'Tím', color: '#7044aa' },
];

const SEASONS: { key: Season | 'autumn' | 'tet'; label: string; note: string; colors: string[]; ready: boolean }[] = [
  { key: 'default', label: 'Mặc định', note: 'Trắng kem, đỏ BenThanh', colors: ['#faf9f6', '#ffffff', '#d0021b'], ready: true },
  { key: 'winter', label: 'Mùa đông', note: 'Xanh băng, tuyết rơi, chim cánh cụt', colors: ['#d4e7fa', '#0b1f3b', '#1a7fe8'], ready: true },
  { key: 'autumn', label: 'Mùa thu', note: 'Lá phong rơi, cam đất, chú sóc', colors: ['#f5efe6', '#45322a', '#b5653a'], ready: true },
  { key: 'tet', label: 'Tết', note: 'Hoa mai, hoa đào, đỏ vàng, Dê Xuân', colors: ['#fff1ee', '#c8102e', '#ffc72c'], ready: true },
];

const KIEU_NUT: { key: ButtonStyle; label: string; note: string }[] = [
  { key: 'A', label: 'Viền', note: 'Gọn, dễ đọc (mặc định)' },
  { key: 'B', label: 'Neon đặc', note: 'Nút chính có quầng sáng' },
  { key: 'C', label: 'Neon viền', note: 'Chỉ có viền phát sáng' },
  { key: 'D', label: 'Viền chạy', note: 'Viền nhiều màu xoay vòng' },
  { key: 'E', label: 'Kính mờ', note: 'Trong như kính' },
  { key: 'F', label: 'Nổi 3D', note: 'Bấm lún như phím thật' },
];

export default function SettingsPage() {
  const [settings, setSettings] = useState<ThemeSettings>(readTheme);
  const tenHieuUng = settings.season === 'autumn' ? 'Hiệu ứng lá rơi' : settings.season === 'tet' ? 'Hiệu ứng hoa mai, hoa đào rơi' : 'Hiệu ứng tuyết rơi';
  const [systemReduce, setSystemReduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const { data: me, mutate: mutateMe } = useSWR<Me>('/auth/me', fetcher);
  const [notify, setNotify] = useState(readNotify);
  useEffect(() => {
    applyTheme(settings);
    const color = window.matchMedia('(prefers-color-scheme: dark)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setSystemReduce(motion.matches);
      applyTheme(settings);
    };
    color.addEventListener('change', update);
    motion.addEventListener('change', update);
    return () => {
      color.removeEventListener('change', update);
      motion.removeEventListener('change', update);
    };
  }, [settings]);

  const change = (next: Partial<ThemeSettings>) => {
    const value = { ...settings, ...next };
    setSettings(value);
    saveTheme(value);
  };

  return (
    <main className="mx-auto flex w-full min-w-0 max-w-[1440px] flex-col gap-6 px-8 py-6 max-[1199px]:px-6 max-md:gap-5 max-md:px-4 max-md:py-5 [&_table_thead]:bg-fill [&_table_thead]:text-xs [&_table_th]:whitespace-nowrap [&_table_td]:py-[18px] settings-page">
      <header className="flex flex-wrap items-center justify-between gap-5 [&_.eyebrow]:hidden [&_h1]:hidden [&_p]:mt-0 [&_p]:max-w-[660px] [&_p]:text-sm [&_p]:leading-[1.65] [&_p]:text-muted">
        <div>
          <p className="eyebrow">KHÔNG GIAN CỦA BẠN</p>
          <h1>Cài đặt giao diện</h1>
          <p>Cá nhân hóa để làm việc thoải mái hơn. Các thay đổi được lưu tự động trên trình duyệt này.</p>
        </div>
      </header>
      <div className="grid grid-cols-[200px_minmax(0,1fr)] items-start gap-5 max-[1199px]:grid-cols-1">
        <aside className="sticky top-[18px] flex flex-col gap-[5px] rounded-[14px] border border-line bg-surface shadow-sm p-[15px] max-[1199px]:hidden [&_p]:px-2.5 [&_p]:py-[7px] [&_p]:text-[0.7rem] [&_p]:font-bold [&_p]:tracking-[0.08em] [&_p]:text-muted [&_a]:flex [&_a]:min-h-[42px] [&_a]:items-center [&_a]:rounded-lg [&_a]:px-2.5 [&_a]:py-2 [&_a]:text-[0.8rem] [&_a:hover]:bg-brand-soft [&_a:hover]:text-brand-text [&_a:focus-visible]:bg-brand-soft [&_a:focus-visible]:text-brand-text [&_small]:mx-2.5 [&_small]:mb-1 [&_small]:mt-[18px] [&_small]:text-[0.73rem] [&_small]:leading-normal [&_small]:text-muted" aria-label="Mục cài đặt">
          <p>MỤC CÀI ĐẶT</p>
          <a href="#settings-season">Chủ đề theo mùa</a>
          <a href="#settings-buttons">Kiểu nút</a>
          <a href="#settings-mode">Giao diện & hiển thị</a>
          <a href="#settings-accent">Màu điểm nhấn</a>
          <a href="#settings-reading">Cỡ chữ & mật độ</a>
          <a href="#settings-account">Tài khoản của tôi</a>
          <a href="#settings-notify">Thông báo & Chuông</a>
          <a href="#settings-keys">Phím tắt</a>
          <small>Thay đổi được lưu tự động trên trình duyệt này.</small>
        </aside>
        <div className="min-w-0 space-y-6">
        <section className="[&>div+div]:border-t [&>div+div]:border-line-soft [&>div+div]:pt-6 space-y-6 rounded-2xl border border-line bg-surface shadow-sm p-4 sm:p-6" aria-label="Chủ đề và kiểu nút">
          <div id="settings-season" className="space-y-4">
            <div>
              <h2 className="font-semibold">Chủ đề theo mùa</h2>
              <p className="text-sm text-muted">Đổi màu nền, khung, nút và trang trí của toàn trang. Mỗi người chọn riêng trên máy của mình.</p>
            </div>
            <div role="group" aria-label="Chủ đề theo mùa" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {SEASONS.map((m) => {
                const dangChon = m.ready && settings.season === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    disabled={!m.ready}
                    aria-pressed={dangChon}
                    onClick={() => change({ season: m.key as Season })}
                    className={`relative flex min-h-[112px] min-w-0 flex-col gap-2 overflow-hidden rounded-xl border p-3 text-left text-sm disabled:opacity-60 ${dangChon ? 'border-2 border-brand bg-brand-faint' : 'border-field bg-surface enabled:hover:border-brand'}`}
                  >
                    <span className="flex gap-1" aria-hidden="true">
                      {m.colors.map((c) => <span key={c} className="size-5 rounded-full border border-line" style={{ backgroundColor: c }} />)}
                    </span>
                    <span className="font-semibold">{m.label}{!m.ready && <span className="ml-1.5 rounded-md bg-fill px-1.5 py-0.5 text-[0.7rem] font-medium text-muted">Sắp có</span>}</span>
                    <span className={`text-xs text-muted ${m.key === 'winter' || m.key === 'autumn' || m.key === 'tet' ? 'pr-9' : ''}`}>{m.note}</span>
                    {m.key === 'winter' && <Penguin className="pointer-events-none absolute -bottom-1 right-1 h-12 w-10 opacity-90" />}
                    {m.key === 'autumn' && <Squirrel className="pointer-events-none absolute -bottom-1 right-1 h-12 w-10 opacity-90" />}
                    {m.key === 'tet' && <DeXuan className="pointer-events-none absolute -bottom-1 right-1 h-12 w-10 opacity-90" />}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">{tenHieuUng}</h3>
                <p className="text-sm text-muted">{settings.season === 'winter' ? 'Tuyết rơi nhẹ trên cả trang, dùng rất ít bộ nhớ. Tắt nếu máy chậm hoặc thấy rối mắt.' : settings.season === 'autumn' ? 'Lá phong rơi chéo nhẹ trên cả trang, dùng rất ít bộ nhớ. Tắt nếu máy chậm hoặc thấy rối mắt.' : settings.season === 'tet' ? 'Cánh hoa mai vàng, hoa đào hồng rơi nhẹ trên cả trang, dùng rất ít bộ nhớ. Tắt nếu máy chậm hoặc thấy rối mắt.' : 'Chỉ có ở chủ đề Mùa đông, Mùa thu và Tết.'}</p>
              </div>
              <Switch label={tenHieuUng} checked={settings.snow} disabled={settings.season === 'default'} onChange={(snow) => change({ snow })} />
            </div>
          </div>
          <div id="settings-buttons" className="space-y-4">
            <div>
              <h2 className="font-semibold">Kiểu nút</h2>
              <p className="text-sm text-muted">Chọn kiểu bạn thích. Màu nút tự theo chủ đề đang dùng (Mùa đông xanh bông tuyết, Mùa thu cam đất, Tết đỏ viền vàng). Rê chuột lên thẻ để xem hiệu ứng.</p>
            </div>
            <div role="group" aria-label="Kiểu nút" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {KIEU_NUT.map((k) => {
                const dangChon = settings.buttonStyle === k.key;
                return (
                  <div
                    key={k.key}
                    role="button"
                    tabIndex={0}
                    data-btn={k.key}
                    aria-pressed={dangChon}
                    aria-label={`Kiểu nút ${k.key}, ${k.label}: ${k.note}`}
                    onClick={() => change({ buttonStyle: k.key })}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); change({ buttonStyle: k.key }); } }}
                    className={`flex min-w-0 cursor-pointer flex-col gap-3 rounded-xl border p-3.5 text-left ${dangChon ? 'border-2 border-brand bg-brand-faint' : 'border-field bg-fill hover:border-brand'}`}
                  >
                    <span className="flex items-baseline gap-2">
                      <strong className="text-base text-brand-text">{k.key}</strong>
                      <span className="text-sm font-semibold">{k.label}</span>
                      <span className="ml-auto text-xs text-muted">{dangChon ? 'Đang dùng' : k.note}</span>
                    </span>
                    <span aria-hidden="true" className="flex flex-wrap items-center gap-2 pt-1.5">
                      <span className="btn btn-primary btn-sm">Tạo chiến dịch</span>
                      <span className="btn btn-secondary btn-sm">Làm lại</span>
                      <span className="chip is-on">Tất cả</span>
                      <span className="chip">Zalo</span>
                    </span>
                    <span aria-hidden="true" className="seg w-full">
                      <button type="button" tabIndex={-1} aria-pressed="true" className="min-h-9 flex-1 !text-sm">Sáng</button>
                      <button type="button" tabIndex={-1} aria-pressed="false" className="min-h-9 flex-1 !text-sm">Tối</button>
                      <button type="button" tabIndex={-1} aria-pressed="false" className="min-h-9 flex-1 !text-sm">Hệ thống</button>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        <section className="[&>div+div]:border-t [&>div+div]:border-line-soft [&>div+div]:pt-6 space-y-6 rounded-2xl border border-line bg-surface shadow-sm p-4 sm:p-6" aria-label="Tùy chọn hiển thị">
          <div id="settings-mode" className="space-y-4">
            <div><h2 className="font-semibold">Chế độ hiển thị</h2><p className="text-sm text-muted">Chọn giao diện phù hợp với ánh sáng nơi làm việc.</p></div>
            <Segmented
              label="Chế độ hiển thị"
              value={settings.mode}
              onChange={(mode) => change({ mode })}
              items={[
                { key: 'light', label: 'Sáng' },
                { key: 'dark', label: 'Tối' },
                { key: 'system', label: 'Theo hệ thống' },
              ]}
            />
            <div className="grid grid-cols-2 gap-3.5 max-[1199px]:grid-cols-1">
              <ThemePreview label="Giao diện sáng" dark={false} accent={settings.accent} customColor={settings.customColor} season={settings.season} active={settings.mode === 'light'} />
              <ThemePreview label="Giao diện tối" dark accent={settings.accent} customColor={settings.customColor} season={settings.season} active={settings.mode === 'dark'} />
            </div>
          </div>
          <div id="settings-accent" className="space-y-3">
            <h2 className="font-semibold">Màu điểm nhấn</h2>
            <p className="text-sm text-muted">{settings.season === 'default' ? 'Màu dùng cho nút chính, trạng thái được chọn và biểu đồ.' : 'Chủ đề theo mùa đang dùng màu riêng nên không chọn được. Chuyển về chủ đề Mặc định để đổi màu điểm nhấn.'}</p>
            <div role="group" aria-label="Chủ đề màu" aria-disabled={settings.season !== 'default'} className={`grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 ${settings.season !== 'default' ? 'opacity-50' : ''}`}>
              {ACCENTS.map((accent) => (
                <button
                  key={accent.key}
                  type="button"
                  aria-pressed={settings.accent === accent.key}
                  disabled={settings.season !== 'default'}
                  onClick={() => change({ accent: accent.key })}
                  className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-left text-sm disabled:cursor-not-allowed ${settings.accent === accent.key ? 'border-brand-text bg-brand-soft font-semibold' : 'border-field bg-surface hover:bg-fill disabled:hover:bg-surface'}`}
                >
                  <span aria-hidden="true" className="size-5 shrink-0 rounded-full border border-line" style={{ backgroundColor: accent.color }} />
                  {accent.label}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={settings.accent === 'custom'}
                disabled={settings.season !== 'default'}
                onClick={() => change({ accent: 'custom' })}
                className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-left text-sm disabled:cursor-not-allowed ${settings.accent === 'custom' ? 'border-brand-text bg-brand-soft font-semibold' : 'border-field bg-surface hover:bg-fill disabled:hover:bg-surface'}`}
              >
                <span aria-hidden="true" className="size-5 shrink-0 rounded-full border border-line" style={{ background: 'conic-gradient(#d0021b, #ffb020, #14784d, #185abc, #7044aa, #d0021b)' }} />
                Tự phối màu
              </button>
            </div>
            {settings.accent === 'custom' && settings.season === 'default' && (
              <TuPhoiMau value={settings.customColor} onChange={(customColor) => change({ customColor })} />
            )}
          </div>
          <div id="settings-reading" className="space-y-2">
            <h2 className="font-semibold">Cỡ chữ</h2>
            <Segmented
              label="Cỡ chữ"
              value={settings.fontSize}
              onChange={(fontSize) => change({ fontSize })}
              items={[
                { key: 'small', label: 'Nhỏ' },
                { key: 'medium', label: 'Vừa' },
                { key: 'large', label: 'Lớn' },
              ]}
            />
          </div>
          <div className="space-y-2">
            <h2 className="font-semibold">Mật độ danh sách hội thoại</h2>
            <Segmented
              label="Mật độ danh sách hội thoại"
              value={settings.density}
              onChange={(density) => change({ density })}
              items={[
                { key: 'comfortable', label: 'Thoáng' },
                { key: 'compact', label: 'Gọn' },
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
            <div>
              <h2 className="font-semibold">Giảm chuyển động</h2>
              <p className="text-sm text-muted">Tắt hiệu ứng nhấp nháy ở hội thoại cần liên hệ, tuyết rơi và viền nút chạy.</p>
            </div>
            <Switch label="Giảm chuyển động" checked={settings.reduceMotion ?? systemReduce} onChange={(reduceMotion) => change({ reduceMotion })} />
          </div>
        </section>

      <section id="settings-notify" className="rounded-2xl border border-line bg-surface shadow-sm p-5">
        <h2 className="mb-1 font-semibold">Thông báo & Chuông</h2>
        <p className="mb-4 text-sm text-muted">Phát tiếng chuông khi có khách đòi gặp nhân viên, đồng nghiệp chuyển khách hoặc đến giờ hẹn nhắc. Lưu trên trình duyệt này.</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium">Bật tiếng chuông</span>
          <div className="flex items-center gap-3">
            <button type="button" className="btn btn-secondary" onClick={() => playChime(true)}>Nghe thử</button>
            <Switch label="Bật tiếng chuông" checked={notify.sound} onChange={(sound) => { const v = { sound }; setNotify(v); saveNotify(v); }} />
          </div>
        </div>
      </section>
      <section id="settings-keys" className="rounded-2xl border border-line bg-surface shadow-sm p-5">
        <h2 className="mb-3 font-semibold">Phím tắt thao tác nhanh</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {[
            ['Esc', 'Đóng bảng đang mở'],
            ['Enter', 'Chọn mẫu trong bảng Câu trả lời nhanh'],
            ['↑ ↓', 'Di chuyển giữa các mẫu'],
            ['Tab', 'Chuyển giữa các ô và nút'],
          ].map(([key, text]) => (
            <li key={key} className="flex items-center gap-3 rounded-lg bg-fill px-3 py-2">
              <kbd className="min-w-10 rounded border border-field bg-surface px-2 py-0.5 text-center font-mono text-xs font-bold">{key}</kbd>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </section>
      <button
        type="button"
        onClick={() => {
          setSettings({ ...DEFAULT_THEME });
          saveTheme(DEFAULT_THEME);
        }}
        className="btn btn-secondary self-start"
      >
        Khôi phục mặc định
      </button>
      <section id="settings-account" className="rounded-2xl border border-line bg-surface shadow-sm p-5"><h2 className="mb-3 font-semibold">Tài khoản của tôi</h2>{!me ? <p className="text-sm text-muted">Đang tải...</p> : <><p className="font-medium">{me.fullName}</p><p className="text-sm text-muted">{me.email} · {me.role === 'ADMIN' ? 'Quản trị viên' : 'Nhân viên tư vấn'}</p>{me.role === 'SALE' && <div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm">Đang trực, nhận khách tự động</span><Switch label="Đang trực" checked={me.onDuty} onChange={async (onDuty) => { await patch('/users/me/duty', { onDuty }); await mutateMe(); }} /></div>}<div className="mt-5 flex flex-wrap gap-2"><Link to="/profile" className="btn btn-secondary">Trang cá nhân (ảnh, họ tên, mật khẩu)</Link><button className="btn btn-secondary" onClick={async () => { await post('/auth/logout'); window.location.href = '/login'; }}>Đăng xuất</button></div></>}</section>
      {me?.role === 'ADMIN' && <AssignSettings />}
        </div>
      </div>
    </main>
  );
}

/** Màu từng chủ đề ở chế độ sáng / tối (chép từ seasons.css, globals.css) để ô xem trước đúng với chủ đề đang chọn. */
type MauXemTruoc = { nen: string; chu: string; vien: string; khung: string; nut: string };
const MAU_XEM_TRUOC: Record<Season, { sang: MauXemTruoc; toi: MauXemTruoc }> = {
  default: {
    sang: { nen: '#f9f8f6', chu: '#222733', vien: '#e6e2da', khung: '#f1f3f7', nut: '' },
    toi: { nen: '#1c1b19', chu: '#eceae6', vien: '#33302c', khung: '#272523', nut: '' },
  },
  winter: {
    sang: { nen: '#e9f3fd', chu: '#0b2340', vien: '#b4d1ec', khung: '#d9eafa', nut: '#1a7fe8' },
    toi: { nen: '#0f2038', chu: '#e6f1ff', vien: '#23406a', khung: '#16304f', nut: '#1a7fe8' },
  },
  autumn: {
    sang: { nen: '#f5efe6', chu: '#2f2219', vien: '#e6d9c6', khung: '#f3ebdf', nut: '#b5653a' },
    toi: { nen: '#181310', chu: '#f2e8dc', vien: '#3a2f26', khung: '#2b231d', nut: '#ad6440' },
  },
  tet: {
    sang: { nen: '#fffcfb', chu: '#2e1418', vien: '#f1d9d6', khung: '#fff0ee', nut: '#c8102e' },
    toi: { nen: '#2a1317', chu: '#fff0e6', vien: '#4a2a2f', khung: '#371a1f', nut: '#c8102e' },
  },
};

function ThemePreview({ label, dark, accent, customColor, season, active }: { label: string; dark: boolean; accent: Accent; customColor: string; season: Season; active: boolean }) {
  const mau = MAU_XEM_TRUOC[season][dark ? 'toi' : 'sang'];
  const color = mau.nut || (accent === 'custom' ? customColor : ACCENTS.find((item) => item.key === accent)?.color) || '#d0021b';
  const vien = { borderColor: mau.vien };
  return (
    <div className={`min-w-0 rounded-xl border p-3.5 text-[0.78rem] ${active ? '!border-2 !border-brand-button' : ''}`} style={{ backgroundColor: mau.nen, color: mau.chu, ...vien }}>
      <div className="flex items-center justify-between">
        <strong>{label}</strong>
        <span className="text-[0.7rem] opacity-70">{active ? 'Đang áp dụng' : 'Xem trước'}</span>
      </div>
      <div className="mt-3 flex flex-col gap-2 rounded-lg border p-2.5" style={vien}>
        <div className="font-bold">Khách hàng · 09:18</div>
        <p className="max-w-[85%] rounded-lg border p-[9px]" style={{ backgroundColor: mau.khung, ...vien }}>Chào bạn, tôi muốn tìm hiểu tour Châu Âu.</p>
        <p className="max-w-[85%] self-end rounded-lg p-[9px]" style={{ backgroundColor: color, color: '#fff' }}>BenThanh Tourist sẵn sàng tư vấn cho bạn.</p>
        <div className="border-t px-0.5 pt-2 opacity-70" style={vien}>Nhập nội dung phản hồi...</div>
      </div>
    </div>
  );
}

/** Tự phối màu điểm nhấn (2026-12-24): bảng chọn màu, mã HEX, 3 ô R G B, và xem trước bằng chính kiểu nút đang dùng. */
function TuPhoiMau({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hexNhap, setHexNhap] = useState(value);
  useEffect(() => setHexNhap(value), [value]);
  const rgb = hexSangRgb(value);
  const tuongPhan = tuongPhanVoiTrang(value);
  const doiHex = (v: string) => {
    const t = v.trim().startsWith('#') ? v.trim() : `#${v.trim()}`;
    setHexNhap(v);
    if (laMaMau(t)) onChange(t.toLowerCase());
  };
  const doiKenh = (i: number, v: string) => {
    const next = [...rgb] as [number, number, number];
    next[i] = Number(v);
    onChange(rgbSangHex(...next));
  };
  return (
    <div className="grid gap-4 rounded-xl border border-line bg-surface p-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <label className="relative block size-14 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-line" style={{ backgroundColor: value }}>
            <span className="sr-only">Bảng chọn màu</span>
            <input type="color" value={value} onChange={(e) => onChange(e.target.value.toLowerCase())} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          </label>
          <div className="min-w-0 flex-1">
            <label htmlFor="ma-mau-hex" className="text-xs font-medium text-muted">Mã màu HEX</label>
            <input
              id="ma-mau-hex"
              value={hexNhap}
              onChange={(e) => doiHex(e.target.value)}
              onBlur={() => setHexNhap(value)}
              maxLength={7}
              spellCheck={false}
              className="mt-1 block min-h-11 w-full rounded-lg border border-field bg-surface px-3 font-mono text-sm uppercase"
            />
          </div>
        </div>
        <fieldset>
          <legend className="text-xs font-medium text-muted">Mã màu RGB (0 – 255)</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {(['R', 'G', 'B'] as const).map((k, i) => (
              <label key={k} className="flex min-h-11 items-center gap-2 rounded-lg border border-field bg-surface px-3 text-sm">
                <span className="font-semibold text-muted">{k}</span>
                <input type="number" min={0} max={255} value={rgb[i]} onChange={(e) => doiKenh(i, e.target.value)} aria-label={`Kênh ${k}`} className="w-full min-w-0 bg-transparent font-mono outline-none" />
              </label>
            ))}
          </div>
        </fieldset>
        <p className={`text-xs ${tuongPhan < 4.5 ? 'text-alert-ink' : 'text-muted'}`}>
          {tuongPhan < 4.5
            ? `Chữ trắng trên màu này khó đọc (tương phản ${tuongPhan.toFixed(1)}:1). Nên chọn màu đậm hơn.`
            : `Chữ trắng trên màu này dễ đọc (tương phản ${tuongPhan.toFixed(1)}:1).`}
        </p>
      </div>
      <div className="space-y-2.5 rounded-xl border border-line bg-page p-3.5">
        <div className="flex items-center justify-between text-xs text-muted"><strong className="text-ink">Xem trước</strong><span>Theo kiểu nút đang dùng</span></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" tabIndex={-1}>Tạo chiến dịch</button>
          <button type="button" className="btn btn-secondary" tabIndex={-1}>Làm lại</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="chip is-on" aria-pressed="true" tabIndex={-1}>Tất cả</button>
          <button type="button" className="chip" tabIndex={-1}>Zalo</button>
        </div>
        <div className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-text">Hội thoại đang chọn · <span className="font-semibold">link màu nhấn</span></div>
        <div className="flex items-end gap-1.5" aria-hidden="true">
          {[40, 65, 50, 85, 60].map((h, i) => <span key={i} className="w-5 rounded-t" style={{ height: h * 0.5, backgroundColor: 'var(--color-brand)', opacity: 0.45 + i * 0.12 }} />)}
          <span className="ml-1 text-xs text-muted">Biểu đồ</span>
        </div>
      </div>
    </div>
  );
}

/** Công tắc chia việc tự động (chỉ admin toàn quyền): tắt khi chưa có nhân viên trực để khỏi lặp dòng "Quá N phút...". */
function AssignSettings() {
  const { data, mutate, error } = useSWR<{ autoAssign: boolean }>('/app-settings', fetcher);
  const [busy, setBusy] = useState(false);
  const [loi, setLoi] = useState('');
  const doi = async (autoAssign: boolean) => {
    setBusy(true);
    setLoi('');
    try {
      await patch('/app-settings', { autoAssign });
      await mutate({ autoAssign }, { revalidate: false });
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không lưu được, thử lại sau');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section id="settings-assign" className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <h2 className="mb-1 font-semibold">Chia việc tự động</h2>
      <p className="mb-3 text-sm text-muted">
        Khi bật, khách đòi gặp nhân viên được chia cho sale đang trực, và nếu sau vài phút chưa ai trả lời thì hệ thống chuyển cho người khác (hiện dòng "Quá 3 phút chưa ai trả lời khách..." trong hội thoại). Tắt khi chưa có nhân viên trực để tránh lặp dòng này. Bật lại khi nhân viên online.
      </p>
      {error ? (
        <p className="text-sm text-alert-ink">Không tải được cài đặt này.</p>
      ) : !data ? (
        <p className="text-sm text-muted">Đang tải...</p>
      ) : (
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-sm">{data.autoAssign ? 'Đang bật' : 'Đang tắt'}</span>
          <Switch label="Chia việc tự động" checked={data.autoAssign} disabled={busy} onChange={doi} />
        </div>
      )}
      {loi && <p className="mt-2 text-sm text-alert-ink">{loi}</p>}
    </section>
  );
}

