import { useEffect, useRef, useId, useState, type ReactNode } from 'react';

export function Switch({ checked, label, onChange, disabled }: { checked: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative my-2 flex h-7 w-12 shrink-0 rounded-full p-[3px] before:absolute before:-inset-y-2 before:inset-x-0 disabled:opacity-50 ${checked ? 'justify-end bg-on' : 'justify-start bg-off'}`}
    >
      <span className="size-[22px] rounded-full bg-white" />
    </button>
  );
}

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="seg w-full sm:w-auto">
      {items.map((t) => (
        <button
          key={t.key}
          type="button"
          aria-pressed={value === t.key}
          onClick={() => onChange(t.key)}
          className="min-h-10 flex-1 !text-sm sm:flex-none sm:px-4"
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm font-medium text-brand-text">
      {children}
    </p>
  );
}

/** Điểm bấm nằm ngoài khung hộp thoại (trên nền mờ phía sau). Bấm bằng bàn phím (toạ độ 0,0) không tính. */
function ngoaiKhung(el: HTMLElement, x: number, y: number, target: EventTarget | null) {
  // Sự kiện từ hộp thoại con lồng bên trong (ví dụ hộp kết quả) nổi lên đây: không tính, để không đóng luôn hộp cha.
  if (!(target instanceof Element) || target.closest('dialog') !== el) return false;
  if (x === 0 && y === 0) return false;
  const r = el.getBoundingClientRect();
  return x < r.left || x > r.right || y < r.top || y > r.bottom;
}

export function Dialog({
  title,
  onClose,
  children,
  variant = 'modal',
  drawerWidth,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  variant?: 'modal' | 'drawer';
  /** Bề rộng ngăn kéo trên máy tính (px), mặc định 360. Điện thoại vẫn toàn màn hình. */
  drawerWidth?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const nhanNgoai = useRef(false);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Đóng hộp chọn file (input type=file) cũng phát sự kiện cancel nổi lên dialog: chỉ đóng khi chính dialog bị huỷ (Esc).
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      // Bấm ra ngoài khung (vùng nền mờ) thì đóng. So theo toạ độ cho chắc trên mọi trình duyệt; phải nhấn chuột xuống ở ngoài luôn,
      // để kéo bôi chữ trong ô nhập rồi thả chuột ra ngoài không làm mất hộp.
      onPointerDown={(e) => {
        nhanNgoai.current = ngoaiKhung(e.currentTarget, e.clientX, e.clientY, e.target);
      }}
      onClick={(e) => {
        if (nhanNgoai.current && ngoaiKhung(e.currentTarget, e.clientX, e.clientY, e.target)) onClose();
        nhanNgoai.current = false;
      }}
      className={`app-dialog ${variant === 'drawer' ? 'app-drawer' : ''}`}
      style={drawerWidth ? { ['--drawer-w' as string]: `${drawerWidth}px` } : undefined}
    >
      <div className="dialog-content">
        <header className="mb-5 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng hộp thoại" className="btn btn-ghost btn-icon shrink-0">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m6 6 12 12M6 18 18 6" />
            </svg>
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/**
 * Hộp thoại theo thiết kế Stitch: chấm đỏ + tiêu đề, thân cuộn bên trong, chân hộp cố định chứa nút.
 * `sheet` = ngăn kéo bên phải. Dưới 640 px thành toàn màn hình. Nền sau làm mờ (::backdrop của .app-dialog).
 */
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = 560,
  sheet,
  top,
  full,
}: {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  sheet?: boolean;
  /** Phần dính dưới tiêu đề, không cuộn (thanh tab, thanh bước). */
  top?: ReactNode;
  /** Phủ kín màn hình (hộp soạn bài viết). */
  full?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const nhanNgoai = useRef(false);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Đóng hộp chọn file (input type=file) cũng phát sự kiện cancel nổi lên dialog: chỉ đóng khi chính dialog bị huỷ (Esc).
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      // Bấm ra ngoài khung (vùng nền mờ) thì đóng. So theo toạ độ cho chắc trên mọi trình duyệt; phải nhấn chuột xuống ở ngoài luôn,
      // để kéo bôi chữ trong ô nhập rồi thả chuột ra ngoài không làm mất hộp.
      onPointerDown={(e) => {
        nhanNgoai.current = ngoaiKhung(e.currentTarget, e.clientX, e.clientY, e.target);
      }}
      onClick={(e) => {
        if (nhanNgoai.current && ngoaiKhung(e.currentTarget, e.clientX, e.clientY, e.target)) onClose();
        nhanNgoai.current = false;
      }}
      style={{ ['--w' as string]: `${width}px` }}
      className={`app-dialog app-modal ${sheet ? 'app-sheet' : ''} ${full ? 'app-full' : ''}`}
    >
      <div className={`flex flex-col ${sheet || full ? 'h-full' :'max-h-[calc(100dvh-32px)] max-sm:h-dvh max-sm:max-h-dvh'}`}>
        <header className="flex items-center gap-3 border-b border-line px-6 py-2.5 max-sm:px-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="flex items-center gap-2 text-lg font-semibold">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand" />
              {title}
            </h2>
            {subtitle && <div className="mt-0.5 text-[0.8125rem] text-muted">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng hộp thoại" className="btn btn-ghost btn-icon shrink-0">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m6 6 12 12M6 18 18 6" />
            </svg>
          </button>
        </header>
        {top}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 max-sm:px-4">{children}</div>
        {footer && <footer className="flex flex-wrap items-center gap-2 border-t border-line bg-page px-6 py-3 max-sm:px-4">{footer}</footer>}
      </div>
    </dialog>
  );
}

/** Thanh tab gạch chân đỏ như hộp Chốt tour của Stitch. */
export function UnderlineTabs<T extends string>({ items, value, onChange, label }: { items: { key: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line px-6 [scrollbar-width:none] max-sm:px-4 [&::-webkit-scrollbar]:hidden">
      {items.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-semibold ${value === t.key ? 'border-brand text-brand-text' : 'border-transparent text-muted hover:text-ink'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

export const inputClass = 'transition-[border-color,box-shadow] duration-150 hover:border-muted min-h-11 w-full rounded-lg border border-field bg-surface px-3 text-sm font-normal text-ink';
/** Nút chính (lớp `.btn-primary` trong globals.css): nền đặc một màu, không bóng. Mỗi màn hình chỉ một nút chính cho việc quan trọng nhất. */
export const primaryClass = 'btn btn-primary';
/** Nút phụ: nền như trang, viền mảnh. */
export const secondaryClass = 'btn btn-secondary';
/** Nút việc nguy hiểm (xoá, huỷ): hình nút phụ, chữ đỏ. */
export const dangerClass = 'btn btn-danger';
/** Nút nhỏ (lọc, gợi ý, thao tác phụ trong bảng). */
export const chipClass = 'btn btn-secondary btn-sm';

/** Dấu cộng nét mảnh cho nút "Thêm / Tạo" (không dùng ký tự "+" trong chữ). */
export function IconPlus() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>;
}

/** Nút xoá bấm 2 lần: lần đầu đổi chữ để xác nhận. */
export function DeleteButton({ onConfirm, label }: { onConfirm: () => void; label: string }) {
  const [hoi, setHoi] = useState(false);
  useEffect(() => {
    if (!hoi) return;
    const t = setTimeout(() => setHoi(false), 4000);
    return () => clearTimeout(t);
  }, [hoi]);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => (hoi ? onConfirm() : setHoi(true))}
      className={`btn btn-sm shrink-0 ${hoi ? 'btn-primary' : 'btn-danger'}`}
    >
      {hoi ? 'Bấm lần nữa để xoá' : 'Xoá'}
    </button>
  );
}

/** "2026-12-11" -> "11/12/2026"; chuỗi rỗng hoặc sai thì trả rỗng. */
function isoSangHienThi(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Ô nhập ngày kiểu dd/mm/yyyy (ô ngày của trình duyệt hiện theo ngôn ngữ máy, thường là mm/dd/yyyy). Giá trị ra vào là "yyyy-mm-dd". */
export function NhapNgay({ id, value, onChange, className, min }: { id?: string; value: string; onChange: (iso: string) => void; className?: string; min?: string }) {
  const [chu, setChu] = useState(() => isoSangHienThi(value));
  useEffect(() => {
    // Chỉ đồng bộ khi giá trị bên ngoài đổi khác với chữ đang gõ (ví dụ mở sửa voucher khác).
    setChu((cu) => {
      const hopLe = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cu);
      const iso = hopLe ? `${hopLe[3]}-${hopLe[2]}-${hopLe[1]}` : '';
      return iso === value ? cu : isoSangHienThi(value);
    });
  }, [value]);
  const doi = (raw: string) => {
    const so = raw.replace(/\D/g, '').slice(0, 8);
    const hienThi = [so.slice(0, 2), so.slice(2, 4), so.slice(4, 8)].filter(Boolean).join('/');
    setChu(hienThi);
    if (so.length === 8) {
      const [d, m, y] = [Number(so.slice(0, 2)), Number(so.slice(2, 4)), Number(so.slice(4, 8))];
      const t = new Date(Date.UTC(y, m - 1, d));
      const dung = t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
      onChange(dung ? `${so.slice(4, 8)}-${so.slice(2, 4)}-${so.slice(0, 2)}` : '');
    } else onChange('');
  };
  const sai = chu.length === 10 && !value;
  const nhoHon = !!value && !!min && value < min;
  return (
    <>
      <input id={id} inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy" maxLength={10} value={chu} onChange={(e) => doi(e.target.value)} aria-invalid={sai || nhoHon} className={className} />
      {(sai || nhoHon) && <span className="mt-1 block text-xs text-brand-text">{sai ? 'Ngày không hợp lệ' : 'Phải sau hoặc bằng ngày bắt đầu'}</span>}
    </>
  );
}

/** Ảnh đại diện khách: có link thì hiện ảnh, không có hoặc ảnh lỗi thì hiện chữ cái cuối của tên. `className` lo kích thước và màu nền của chữ. */
export function AnhKhach({ ten, anh, className }: { ten: string; anh?: string | null; className: string }) {
  const [loi, setLoi] = useState(false);
  useEffect(() => setLoi(false), [anh]);
  if (anh && !loi) {
    return <img src={anh} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setLoi(true)} className={`${className} object-cover`} />;
  }
  return <span aria-hidden="true" className={className}>{ten.trim().split(' ').pop()?.charAt(0)}</span>;
}

/** Mỗi bảng 10 dòng một trang (chủ dự án chốt 2026-11-17). */
export const PAGE_SIZE = 10;

/** Chia trang phía trình duyệt cho danh sách đã tải hết. Đổi bộ lọc (danh sách đổi độ dài) thì về trang 1. */
export function usePaged<T>(items: T[] | undefined, size = PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const total = items?.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / size));
  const cur = Math.min(page, pages);
  useEffect(() => setPage(1), [total]);
  return { page: cur, setPage, total, pageSize: size, rows: (items ?? []).slice((cur - 1) * size, cur * size) };
}

/** Thanh chuyển trang: "11–20 / 57" và các nút số trang. Ẩn khi chỉ có 1 trang. */
export function Pager({ page, total, pageSize = PAGE_SIZE, onChange, className = '' }: { page: number; total: number; pageSize?: number; onChange: (p: number) => void; className?: string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return total ? <p className={`mt-3 text-xs text-muted ${className}`}>{total.toLocaleString('vi-VN')} dòng</p> : null;
  const from = Math.max(1, Math.min(page - 2, pages - 4));
  const nums = Array.from({ length: Math.min(5, pages) }, (_, i) => from + i);
  const nut = 'btn btn-secondary btn-sm min-w-9 !px-2';
  return (
    <nav aria-label="Chuyển trang" className={`mt-3 flex flex-wrap items-center justify-between gap-2 ${className}`}>
      <span className="text-xs text-muted">{((page - 1) * pageSize + 1).toLocaleString('vi-VN')}–{Math.min(page * pageSize, total).toLocaleString('vi-VN')} / {total.toLocaleString('vi-VN')} dòng</span>
      <div className="flex items-center gap-1">
        <button type="button" className={nut} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước">‹</button>
        {nums[0] > 1 && <span className="px-1 text-muted">…</span>}
        {nums.map((n) => (
          <button key={n} type="button" onClick={() => onChange(n)} aria-current={n === page ? 'page' : undefined} className={nut}>{n}</button>
        ))}
        {nums[nums.length - 1] < pages && <span className="px-1 text-muted">…</span>}
        <button type="button" className={nut} disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Trang sau">›</button>
      </div>
    </nav>
  );
}

/** Nút sao chép có báo "Đã chép" 2 giây; trình duyệt chặn bộ nhớ tạm thì báo để người dùng tự chọn và chép. */
export function CopyButton({ text, label = 'Sao chép', className = '' }: { text: string; label?: string; className?: string }) {
  const [tt, setTt] = useState<'' | 'ok' | 'loi'>('');
  const chep = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setTt('ok');
    } catch {
      setTt('loi');
    }
    setTimeout(() => setTt(''), 2000);
  };
  return (
    <button type="button" onClick={() => void chep()} aria-live="polite" className={className || 'btn btn-secondary btn-sm'}>
      {tt === 'ok' ? 'Đã chép' : tt === 'loi' ? 'Không chép được, hãy chọn và chép tay' : label}
    </button>
  );
}

/**
 * Hộp thông báo (2026-12-08): thay cho việc bấm nút mà không có gì xảy ra (chưa chọn khách, chưa chọn bài, quá số tối đa...).
 * Dùng khung `.app-dialog` và token màu nên đổi theo chủ đề mùa. Không dùng `alert` của trình duyệt.
 * Cách dùng: `const [hopTB, thongBao] = useThongBao();` rồi đặt `{hopTB}` trong JSX, gọi `thongBao('Tiêu đề', 'Nội dung')`.
 */
export function HopThongBao({ tieuDe, noiDung, onClose }: { tieuDe: string; noiDung: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const nut = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const textId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    nut.current?.focus();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(e) => {
        // Đóng hộp chọn file (input type=file) cũng phát sự kiện cancel nổi lên dialog: chỉ đóng khi chính dialog bị huỷ (Esc).
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="app-dialog"
      style={{ width: 'min(420px, calc(100vw - 32px))' }}
    >
      <div className="dialog-content flex gap-4">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-faint text-brand-text">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v4h1" /></svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-base font-semibold text-ink">{tieuDe}</h2>
          <div id={textId} className="mt-1 text-sm leading-relaxed text-muted">{noiDung}</div>
          <div className="mt-5 flex justify-end">
            <button ref={nut} type="button" onClick={onClose} className="btn btn-primary">Đã hiểu</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function useThongBao() {
  const [tb, setTb] = useState<{ tieuDe: string; noiDung: ReactNode } | null>(null);
  const hop = tb ? <HopThongBao tieuDe={tb.tieuDe} noiDung={tb.noiDung} onClose={() => setTb(null)} /> : null;
  return [hop, (tieuDe: string, noiDung: ReactNode) => setTb({ tieuDe, noiDung })] as const;
}
