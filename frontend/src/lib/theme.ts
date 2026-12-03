export type ThemeMode = 'light' | 'dark' | 'system';
export type Accent = 'red' | 'blue' | 'green' | 'purple';
export type FontSize = 'small' | 'medium' | 'large';
export type Density = 'comfortable' | 'compact';
/** Chủ đề theo mùa (2026-12-01): đổi màu toàn trang và thêm trang trí. Tết thêm 2026-12-03. */
export type Season = 'default' | 'winter' | 'autumn' | 'tet';
/** 6 kiểu nút, mỗi người tự chọn; màu nút lấy theo chủ đề nên kiểu nào cũng đổi theo mùa. */
export type ButtonStyle = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type ThemeSettings = { mode: ThemeMode; accent: Accent; fontSize: FontSize; density: Density; reduceMotion: boolean | null; season: Season; buttonStyle: ButtonStyle; snow: boolean };

export const THEME_KEY = 'btt_ui_settings';
export const DEFAULT_THEME: ThemeSettings = { mode: 'system', accent: 'red', fontSize: 'medium', density: 'comfortable', reduceMotion: null, season: 'default', buttonStyle: 'A', snow: true };

export function readTheme(): ThemeSettings {
  try {
    const value = JSON.parse(localStorage.getItem(THEME_KEY) ?? '{}') as Partial<ThemeSettings>;
    return {
      mode: ['light', 'dark', 'system'].includes(value.mode ?? '') ? value.mode! : 'system',
      accent: ['red', 'blue', 'green', 'purple'].includes(value.accent ?? '') ? value.accent! : 'red',
      fontSize: ['small', 'medium', 'large'].includes(value.fontSize ?? '') ? value.fontSize! : 'medium',
      density: ['comfortable', 'compact'].includes(value.density ?? '') ? value.density! : 'comfortable',
      reduceMotion: typeof value.reduceMotion === 'boolean' ? value.reduceMotion : null,
      season: value.season === 'winter' || value.season === 'autumn' || value.season === 'tet' ? value.season : 'default',
      buttonStyle: /^[A-F]$/.test(value.buttonStyle ?? '') ? value.buttonStyle! : 'A',
      snow: typeof value.snow === 'boolean' ? value.snow : true,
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
  root.style.fontSize = { small: '14px', medium: '16px', large: '18px' }[settings.fontSize];
}

export function saveTheme(settings: ThemeSettings) {
  try { localStorage.setItem(THEME_KEY, JSON.stringify(settings)); } catch { /* Trình duyệt riêng tư có thể chặn lưu. */ }
  applyTheme(settings);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Phát khi cài đặt giao diện đổi, để tuyết rơi, chim cánh cụt... bật tắt ngay không cần tải lại trang. */
export const THEME_EVENT = 'btt-theme-change';
