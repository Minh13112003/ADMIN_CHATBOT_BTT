export type ThemeMode = 'light' | 'dark' | 'system';
/** 'custom' (2026-12-24): người dùng tự phối màu, mã màu lưu ở customColor. */
export type Accent = 'red' | 'blue' | 'green' | 'purple' | 'custom';
export type FontSize = 'small' | 'medium' | 'large';
export type Density = 'comfortable' | 'compact';
/** Chủ đề theo mùa (2026-12-01): đổi màu toàn trang và thêm trang trí. Tết thêm 2026-12-03. */
export type Season = 'default' | 'winter' | 'autumn' | 'tet';
/** 6 kiểu nút, mỗi người tự chọn; màu nút lấy theo chủ đề nên kiểu nào cũng đổi theo mùa. */
export type ButtonStyle = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type ThemeSettings = { mode: ThemeMode; accent: Accent; fontSize: FontSize; density: Density; reduceMotion: boolean | null; season: Season; buttonStyle: ButtonStyle; snow: boolean; customColor: string };

export const THEME_KEY = 'btt_ui_settings';
export const DEFAULT_THEME: ThemeSettings = { mode: 'system', accent: 'red', fontSize: 'medium', density: 'comfortable', reduceMotion: null, season: 'default', buttonStyle: 'A', snow: true, customColor: '#0f766e' };

export function readTheme(): ThemeSettings {
  try {
    const value = JSON.parse(localStorage.getItem(THEME_KEY) ?? '{}') as Partial<ThemeSettings>;
    return {
      mode: ['light', 'dark', 'system'].includes(value.mode ?? '') ? value.mode! : 'system',
      accent: ['red', 'blue', 'green', 'purple', 'custom'].includes(value.accent ?? '') ? value.accent! : 'red',
      fontSize: ['small', 'medium', 'large'].includes(value.fontSize ?? '') ? value.fontSize! : 'medium',
      density: ['comfortable', 'compact'].includes(value.density ?? '') ? value.density! : 'comfortable',
      reduceMotion: typeof value.reduceMotion === 'boolean' ? value.reduceMotion : null,
      season: value.season === 'winter' || value.season === 'autumn' || value.season === 'tet' ? value.season : 'default',
      buttonStyle: /^[A-F]$/.test(value.buttonStyle ?? '') ? value.buttonStyle! : 'A',
      snow: typeof value.snow === 'boolean' ? value.snow : true,
      customColor: laMaMau(value.customColor) ? value.customColor.toLowerCase() : DEFAULT_THEME.customColor,
    };
  } catch { return { ...DEFAULT_THEME }; }
}

export function applyTheme(settings: ThemeSettings) {
  const root = document.documentElement;
  const dark = settings.mode === 'dark' || (settings.mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.accent = settings.accent;
  root.dataset.density = settings.density;
  root.dataset.reduceMotion = settings.reduceMotion === null
    ? (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'true' : 'false')
    : String(settings.reduceMotion);
  root.dataset.season = settings.season;
  root.dataset.btn = settings.buttonStyle;
  root.dataset.snow = String(settings.snow);
  apMauTuPhoi(root, settings.accent === 'custom' && settings.season === 'default' ? settings.customColor : null, dark);
  root.style.fontSize = { small: '14px', medium: '16px', large: '18px' }[settings.fontSize];
}

export function saveTheme(settings: ThemeSettings) {
  try { localStorage.setItem(THEME_KEY, JSON.stringify(settings)); } catch { /* Trình duyệt riêng tư có thể chặn lưu. */ }
  applyTheme(settings);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Phát khi cài đặt giao diện đổi, để tuyết rơi, chim cánh cụt... bật tắt ngay không cần tải lại trang. */
export const THEME_EVENT = 'btt-theme-change';

/** Mã màu dạng #rrggbb. */
export function laMaMau(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
}

export function hexSangRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbSangHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x) || 0)).toString(16).padStart(2, '0')).join('');
}

/** Tỷ lệ tương phản giữa chữ trắng và màu nền (theo WCAG); dưới 4,5 thì chữ trắng trên nút khó đọc. */
export function tuongPhanVoiTrang(hex: string): number {
  const kenh = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = hexSangRgb(hex);
  const L = 0.2126 * kenh(r) + 0.7152 * kenh(g) + 0.0722 * kenh(b);
  return 1.05 / (L + 0.05);
}

const BIEN_MAU = ['--color-brand', '--color-brand-button', '--color-brand-dark', '--color-brand-text', '--color-brand-soft', '--color-brand-faint', '--btn-2', '--btn-3'];

/** Màu tự phối: đặt token màu thương hiệu thẳng trên thẻ html (đè lên các bộ màu có sẵn); null thì gỡ ra. */
function apMauTuPhoi(root: HTMLElement, hex: string | null, dark: boolean) {
  if (!hex) { BIEN_MAU.forEach((k) => root.style.removeProperty(k)); return; }
  const tron = (pt: number, voi: string) => `color-mix(in oklab, ${hex} ${pt}%, ${voi})`;
  const mau: Record<string, string> = dark
    ? {
        '--color-brand-button': hex,
        '--color-brand-dark': tron(78, '#000'),
        '--color-brand': tron(55, '#fff'),
        '--color-brand-text': tron(45, '#fff'),
        '--color-brand-soft': tron(22, '#1c1b19'),
        '--color-brand-faint': tron(12, '#1c1b19'),
      }
    : {
        '--color-brand-button': hex,
        '--color-brand-dark': tron(78, '#000'),
        '--color-brand': hex,
        '--color-brand-text': tron(78, '#000'),
        '--color-brand-soft': tron(12, '#fff'),
        '--color-brand-faint': tron(5, '#fff'),
      };
  mau['--btn-2'] = tron(65, '#fff');
  mau['--btn-3'] = tron(35, '#fff');
  Object.entries(mau).forEach(([k, v]) => root.style.setProperty(k, v));
}
