import { strFromU8, unzipSync } from 'fflate';

/** Rút chữ và ảnh từ Word (.docx), Excel (.xlsx). Hai loại này là file zip chứa XML; chỉ đọc chữ, không chạy macro hay công thức. */
export type TepOffice = { loai: 'docx' | 'xlsx'; chu: string; anh: Uint8Array[] };

const GIAI_NEN_TOI_DA = 40 * 1024 * 1024;
const TOI_DA_TRANG_TINH = 5;
const TOI_DA_DONG = 1000;

const KY_TU: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const giai = (s: string) => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (g, h?: string, d?: string, t?: string) => {
  const n = h ? parseInt(h, 16) : d ? Number(d) : 0;
  return t ? KY_TU[t] ?? g : n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : g;
});

function chuWord(xml: string): string {
  // Bản dự phòng của khung chữ lặp lại đúng nội dung khung, bỏ để không đọc hai lần.
  const x = xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  let ra = '';
  let bang = 0;
  for (const m of x.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<(\/?)w:(tbl|tr|tc|p|tab|br)(?=[\s/>])[^>]*>/g)) {
    if (m[1] !== undefined) { ra += giai(m[1]); continue; }
    const dong = m[2] === '/';
    if (m[3] === 'tbl') bang += dong ? -1 : 1;
    else if (m[3] === 'tab' && !dong) ra += '\t';
    else if (m[3] === 'br') ra += bang ? ' ' : '\n';
    else if (m[3] === 'p' && dong) ra += bang ? ' ' : '\n';
    else if (m[3] === 'tc' && dong) ra += '\t';
    else if (m[3] === 'tr' && dong) ra += '\n';
  }
  return ra;
}

/** Số ngày của Excel → chữ dd/mm/yyyy, kèm hoặc chỉ có giờ. */
export function ngayExcel(n: number, coNgay: boolean, coGio: boolean): string {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n * 1440) * 60_000);
  if (Number.isNaN(d.getTime())) return String(n);
  const iso = d.toISOString();
  const ngay = iso.slice(0, 10).split('-').reverse().join('/');
  return [coNgay && n >= 1 ? ngay : '', coGio ? iso.slice(11, 16) : ''].filter(Boolean).join(' ') || String(n);
}

function chuExcel(tep: Record<string, Uint8Array>): string {
  const doc = (t: string) => (tep[t] ? strFromU8(tep[t]) : '');
  const ghep = (x: string) => giai([...x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => m[1]).join(''));
  const chung = [...doc('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => ghep(m[1]));
  const kieu = doc('xl/styles.xml');
  const dang = new Map([...kieu.matchAll(/<numFmt\s[^>]*?numFmtId="(\d+)"[^>]*?formatCode="([^"]*)"/g)].map((m) => [Number(m[1]), giai(m[2]).replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')]));
  const xf = [.../<cellXfs[\s\S]*?<\/cellXfs>/.exec(kieu)?.[0].matchAll(/<xf\s[^>]*?numFmtId="(\d+)"/g) ?? []].map((m) => {
    const id = Number(m[1]);
    const f = dang.get(id) ?? '';
    return { ngay: (id >= 14 && id <= 17) || id === 22 || /[dy]/i.test(f), gio: (id >= 18 && id <= 22) || (id >= 45 && id <= 47) || /h/i.test(f) };
  });
  const cotSo = (r: string) => [...r.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const trang = Object.keys(tep).filter((t) => /^xl\/worksheets\/sheet\d+\.xml$/.test(t)).sort((a, b) => parseInt(a.slice(19), 10) - parseInt(b.slice(19), 10)).slice(0, TOI_DA_TRANG_TINH);
  return trang.map((t) => [...doc(t).matchAll(/<row[\s>][\s\S]*?<\/row>/g)].slice(0, TOI_DA_DONG).map((r) => {
    const o: string[] = [];
    for (const c of r[0].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const vi = /\br="([A-Z]{1,3})\d+"/.exec(c[1])?.[1];
      const loai = /\bt="(\w+)"/.exec(c[1])?.[1];
      const v = /<v>([^<]*)<\/v>/.exec(c[2] ?? '')?.[1];
      const k = xf[Number(/\bs="(\d+)"/.exec(c[1])?.[1] ?? -1)];
      const cot = vi ? cotSo(vi) : o.length;
      if (cot > 100) continue;
      o[cot] = loai === 's' ? chung[Number(v)] ?? '' : loai === 'inlineStr' ? ghep(c[2] ?? '') : v === undefined ? '' : !loai || loai === 'n' ? (k && (k.ngay || k.gio) ? ngayExcel(Number(v), k.ngay, k.gio) : v) : giai(v);
    }
    return Array.from(o, (x) => (x ?? '').replace(/\s+/g, ' ').trim()).join('\t');
  }).filter((d) => d.trim()).join('\n')).join('\n\n');
}

/** null: không phải Word / Excel. Ném lỗi khi file hỏng hoặc giải nén ra quá lớn. */
export function docOffice(b: Buffer): TepOffice | null {
  let tong = 0;
  const tep = unzipSync(b, {
    filter: (f) => {
      if (!/^(word\/(document|header\d*|footer\d*)\.xml|xl\/(sharedStrings|styles|workbook)\.xml|xl\/worksheets\/sheet\d+\.xml|(word|xl)\/media\/[^/]+\.(png|jpe?g|webp))$/i.test(f.name)) return false;
      tong += f.originalSize;
      if (tong > GIAI_NEN_TOI_DA) throw new Error('giải nén quá lớn');
      return true;
    },
  });
  const loai = tep['word/document.xml'] ? 'docx' : tep['xl/workbook.xml'] ? 'xlsx' : null;
  if (!loai) return null;
  const phan = (re: RegExp) => Object.keys(tep).filter((t) => re.test(t)).map((t) => chuWord(strFromU8(tep[t]))).join('\n');
  const chu = loai === 'xlsx' ? chuExcel(tep) : [phan(/header/), chuWord(strFromU8(tep['word/document.xml'])), phan(/footer/)].join('\n');
  const anh = Object.keys(tep).filter((t) => t.includes('/media/')).map((t) => tep[t]).sort((x, y) => y.length - x.length).slice(0, 3);
  return { loai, chu, anh };
}
