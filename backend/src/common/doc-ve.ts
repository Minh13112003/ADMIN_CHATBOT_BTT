import { chuanHoaVe, loiVe, type ChangBay, type HanhKhachBay, type VeMayBay } from './ve-may-bay';

/**
 * Đọc vé máy bay từ chữ rút ra khỏi ảnh, PDF, Word, Excel (2026-12-31). Chạy ngay trên máy chủ, không gửi vé cho AI
 * (chủ dự án chốt). Đọc theo quy tắc nên có thể thiếu hoặc nhầm: sale luôn xem lại trước khi gửi, mục không chắc thì để trống.
 */
export type KetQuaDocVe = { ve: VeMayBay; thieu: string | null; canhBao: string[] };
export type LoiDocVe = { loi: string };

const HANG: Record<string, string> = {
  VN: 'Vietnam Airlines', VJ: 'Vietjet Air', QH: 'Bamboo Airways', '9G': 'Sun PhuQuoc Airways', VU: 'Vietravel Airlines', BL: 'Pacific Airlines',
  VZ: 'Thai Vietjet Air', K6: 'Cambodia Airways', QV: 'Lao Airlines', TG: 'Thai Airways', FD: 'Thai AirAsia', SL: 'Thai Lion Air', PG: 'Bangkok Airways', DD: 'Nok Air',
  SQ: 'Singapore Airlines', TR: 'Scoot', MH: 'Malaysia Airlines', AK: 'AirAsia', D7: 'AirAsia X', OD: 'Batik Air Malaysia', GA: 'Garuda Indonesia', QZ: 'Indonesia AirAsia',
  PR: 'Philippine Airlines', '5J': 'Cebu Pacific', KE: 'Korean Air', OZ: 'Asiana Airlines', '7C': 'Jeju Air', LJ: 'Jin Air', TW: "T'way Air", ZE: 'Eastar Jet', BX: 'Air Busan', RS: 'Air Seoul',
  JL: 'Japan Airlines', NH: 'ANA', MM: 'Peach', GK: 'Jetstar Japan', JQ: 'Jetstar', CX: 'Cathay Pacific', HX: 'Hong Kong Airlines', UO: 'HK Express', NX: 'Air Macau',
  CI: 'China Airlines', BR: 'EVA Air', IT: 'Tigerair Taiwan', JX: 'Starlux', CA: 'Air China', CZ: 'China Southern', MU: 'China Eastern', HU: 'Hainan Airlines', MF: 'Xiamen Airlines',
  '3U': 'Sichuan Airlines', ZH: 'Shenzhen Airlines', SC: 'Shandong Airlines', HO: 'Juneyao Air', '9C': 'Spring Airlines', AI: 'Air India', '6E': 'IndiGo', UL: 'SriLankan Airlines',
  QR: 'Qatar Airways', EK: 'Emirates', EY: 'Etihad', TK: 'Turkish Airlines', SV: 'Saudia', WY: 'Oman Air', MS: 'EgyptAir', SU: 'Aeroflot', KC: 'Air Astana',
  LH: 'Lufthansa', AF: 'Air France', KL: 'KLM', LX: 'Swiss', OS: 'Austrian', BA: 'British Airways', AY: 'Finnair', LO: 'LOT', AZ: 'ITA Airways', QF: 'Qantas', NZ: 'Air New Zealand',
  UA: 'United Airlines', AA: 'American Airlines', DL: 'Delta', AC: 'Air Canada',
};
/** Mã hãng được phép cách số bằng khoảng trắng ở bất cứ đâu; hãng khác thì phải đứng sau chữ "chuyến bay" để không nhầm chữ thường gặp. */
const HANG_TRONG_NUOC = 'VN|VJ|QH|9G|VU|BL';

/** Mã sân bay → tên hiện cho khách và các cách viết (không dấu, in hoa) hay gặp trên vé. */
const SAN_BAY: Record<string, [string, string[]]> = {
  SGN: ['TP.HCM', ['HO CHI MINH', 'TP HCM', 'TP.HCM', 'TPHCM', 'TAN SON NHAT', 'SAI GON', 'SAIGON']], HAN: ['Hà Nội', ['HA NOI', 'HANOI', 'NOI BAI']], DAD: ['Đà Nẵng', ['DA NANG', 'DANANG']],
  CXR: ['Nha Trang', ['NHA TRANG', 'CAM RANH']], PQC: ['Phú Quốc', ['PHU QUOC']], DLI: ['Đà Lạt', ['DA LAT', 'DALAT', 'LIEN KHUONG']], HUI: ['Huế', ['HUE', 'PHU BAI']], HPH: ['Hải Phòng', ['HAI PHONG', 'CAT BI']],
  VII: ['Vinh', ['VINH']], VCA: ['Cần Thơ', ['CAN THO']], UIH: ['Quy Nhơn', ['QUY NHON', 'QUI NHON', 'PHU CAT']], VDO: ['Vân Đồn', ['VAN DON', 'QUANG NINH']], VDH: ['Đồng Hới', ['DONG HOI', 'QUANG BINH']],
  THD: ['Thanh Hoá', ['THANH HOA', 'THO XUAN']], BMV: ['Buôn Ma Thuột', ['BUON MA THUOT', 'BUON ME THUOT']], PXU: ['Pleiku', ['PLEIKU']], VCL: ['Chu Lai', ['CHU LAI']], TBB: ['Tuy Hoà', ['TUY HOA', 'PHU YEN']],
  DIN: ['Điện Biên', ['DIEN BIEN']], VCS: ['Côn Đảo', ['CON DAO']], VKG: ['Rạch Giá', ['RACH GIA']], CAH: ['Cà Mau', ['CA MAU']], LTH: ['Long Thành', ['LONG THANH']],
  BKK: ['Bangkok', ['SUVARNABHUMI', 'BANGKOK']], DMK: ['Bangkok Don Mueang', ['DON MUEANG', 'DON MUANG']], HKT: ['Phuket', ['PHUKET']], CNX: ['Chiang Mai', ['CHIANG MAI']], SIN: ['Singapore', ['SINGAPORE', 'CHANGI']], KUL: ['Kuala Lumpur', ['KUALA LUMPUR']],
  DPS: ['Bali', ['DENPASAR', 'BALI']], CGK: ['Jakarta', ['JAKARTA']], MNL: ['Manila', ['MANILA']], KLO: ['Boracay (Kalibo)', ['KALIBO']], MPH: ['Boracay (Caticlan)', ['CATICLAN']], PNH: ['Phnom Penh', ['PHNOM PENH']], SAI: ['Siem Reap', ['SIEM REAP']], VTE: ['Viêng Chăn', ['VIENTIANE']], LPQ: ['Luang Prabang', ['LUANG PRABANG']], RGN: ['Yangon', ['YANGON']],
  NRT: ['Tokyo Narita', ['NARITA']], HND: ['Tokyo Haneda', ['HANEDA']], KIX: ['Osaka Kansai', ['KANSAI', 'OSAKA']], NGO: ['Nagoya', ['NAGOYA', 'CHUBU']], FUK: ['Fukuoka', ['FUKUOKA']], CTS: ['Sapporo', ['SAPPORO', 'CHITOSE']], OKA: ['Okinawa', ['OKINAWA', 'NAHA']],
  ICN: ['Seoul Incheon', ['INCHEON', 'SEOUL']], GMP: ['Seoul Gimpo', ['GIMPO']], PUS: ['Busan', ['BUSAN']], CJU: ['Jeju', ['JEJU']], TPE: ['Đài Bắc', ['TAIPEI', 'DAI BAC', 'TAOYUAN']], KHH: ['Cao Hùng', ['KAOHSIUNG', 'CAO HUNG']], RMQ: ['Đài Trung', ['TAICHUNG', 'DAI TRUNG']],
  HKG: ['Hong Kong', ['HONG KONG', 'HONGKONG']], MFM: ['Macau', ['MACAU', 'MACAO']], PEK: ['Bắc Kinh', ['BEIJING', 'BAC KINH']], PKX: ['Bắc Kinh Daxing', ['DAXING']], PVG: ['Thượng Hải Pudong', ['PUDONG', 'SHANGHAI', 'THUONG HAI']], SHA: ['Thượng Hải Hongqiao', ['HONGQIAO']], CAN: ['Quảng Châu', ['GUANGZHOU', 'QUANG CHAU']], SZX: ['Thâm Quyến', ['SHENZHEN', 'THAM QUYEN']], CTU: ['Thành Đô', ['CHENGDU', 'THANH DO']], TFU: ['Thành Đô Tianfu', ['TIANFU']], CKG: ['Trùng Khánh', ['CHONGQING', 'TRUNG KHANH']], KMG: ['Côn Minh', ['KUNMING', 'CON MINH']], LJG: ['Lệ Giang', ['LIJIANG', 'LE GIANG']], DYG: ['Trương Gia Giới', ['ZHANGJIAJIE', 'TRUONG GIA GIOI']], XIY: ['Tây An', ['XI AN', 'TAY AN']], CSX: ['Trường Sa', ['CHANGSHA']], HGH: ['Hàng Châu', ['HANGZHOU', 'HANG CHAU']],
  SYD: ['Sydney', ['SYDNEY']], MEL: ['Melbourne', ['MELBOURNE']], BNE: ['Brisbane', ['BRISBANE']], PER: ['Perth', ['PERTH']], AKL: ['Auckland', ['AUCKLAND']], DEL: ['Delhi', ['NEW DELHI']], BOM: ['Mumbai', ['MUMBAI']], CMB: ['Colombo', ['COLOMBO']],
  DXB: ['Dubai', ['DUBAI']], AUH: ['Abu Dhabi', ['ABU DHABI']], DOH: ['Doha', ['DOHA']], IST: ['Istanbul', ['ISTANBUL']], CAI: ['Cairo', ['CAIRO']], SVO: ['Moscow', ['MOSCOW', 'SHEREMETYEVO']], LED: ['St. Petersburg', ['PETERSBURG']],
  CDG: ['Paris', ['PARIS', 'CHARLES DE GAULLE']], LHR: ['London Heathrow', ['HEATHROW', 'LONDON']], LGW: ['London Gatwick', ['GATWICK']], FRA: ['Frankfurt', ['FRANKFURT']], MUC: ['Munich', ['MUNICH']], ZRH: ['Zurich', ['ZURICH']], GVA: ['Geneva', ['GENEVA']], FCO: ['Rome', ['ROME', 'FIUMICINO']], MXP: ['Milan', ['MILAN', 'MALPENSA']], AMS: ['Amsterdam', ['AMSTERDAM']], VIE: ['Vienna', ['VIENNA']], PRG: ['Prague', ['PRAGUE']],
  LAX: ['Los Angeles', ['LOS ANGELES']], SFO: ['San Francisco', ['SAN FRANCISCO']], JFK: ['New York', ['NEW YORK']], SEA: ['Seattle', ['SEATTLE']], YVR: ['Vancouver', ['VANCOUVER']], YYZ: ['Toronto', ['TORONTO']],
};
const THANG: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };

/** Bỏ dấu, in hoa, giữ nguyên số ký tự để vị trí tìm được dùng lại trên chữ gốc. */
const phang = (s: string) => s.replace(/[^\x00-\x7f]/gu, (c) => {
  const k = c.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  return k.length === c.length ? k : c;
}).replace(/[a-z]/g, (c) => c.toUpperCase());

type Moc<T> = { tu: number; v: T };
const hai = (n: number | string) => String(n).padStart(2, '0');
const congNgay = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

function timNgay(p: string, homNay: string): Moc<string>[] {
  const ra: (Moc<string> & { den: number })[] = [];
  const them = (m: RegExpMatchArray, d: string, t: number, n?: string) => {
    let nam = n ? Number(n) : 0;
    if (n && n.length === 2) nam += 2000;
    let dd = Number(d);
    if (t > 12 && dd <= 12) [dd, t] = [t, dd]; // Kiểu Mỹ mm/dd
    const iso = (y: number) => `${y}-${hai(t)}-${hai(dd)}`;
    if (!nam) nam = Number(homNay.slice(0, 4)) + (iso(Number(homNay.slice(0, 4))) < congNgay(homNay, -30) ? 1 : 0); // "14JAN" không ghi năm: lần tới gần nhất
    const s = iso(nam);
    const that = new Date(`${s}T00:00:00Z`);
    if (Number.isNaN(that.getTime()) || that.toISOString().slice(0, 10) !== s) return;
    const tu = m.index!;
    if (ra.some((x) => tu < x.den && tu + m[0].length > x.tu)) return;
    // Ngày sinh, ngày xuất vé, ngày đặt không phải ngày bay.
    if (/(NGAY SINH|DOB|BIRTH|NGAY XUAT( VE)?|ISSUED?( DATE| ON)?|DATE OF ISSUE|NGAY DAT( CHO| VE)?|BOOKING DATE|BOOKED ON|HAN (THANH TOAN|DUNG))[^\d\n]{0,18}$/.test(p.slice(Math.max(0, tu - 45), tu))) return;
    ra.push({ tu, den: tu + m[0].length, v: s });
  };
  for (const m of p.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) them(m, m[3], Number(m[2]), m[1]);
  for (const m of p.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})(?!\d)/g)) them(m, m[1], Number(m[2]), m[3]);
  for (const m of p.matchAll(/\b(\d{1,2})[\s-]*(?:THANG|THG|TH)\.?\s*(\d{1,2})(?:[\s,/-]*(?:NAM\s*)?(20\d{2}))?(?!\d)/g)) them(m, m[1], Number(m[2]), m[3]);
  for (const m of p.matchAll(/\b(\d{1,2})[\s-]*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?(?:[\s,'-]*(20\d{2}|\d{2})(?![\d:H]))?/g)) them(m, m[1], THANG[m[2]], m[3]);
  for (const m of p.matchAll(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s+(\d{1,2})(?:ST|ND|RD|TH)?,?\s+(20\d{2})/g)) them(m, m[2], THANG[m[1]], m[3]);
  return ra.sort((a, b) => a.tu - b.tu);
}

function timGio(p: string): Moc<string>[] {
  const ra: Moc<string>[] = [];
  for (const m of p.matchAll(/(?<![\d:.,])([01]?\d|2[0-3])\s?([:H])\s?([0-5]\d)(?::[0-5]\d)?(?![\d:])\s*(AM|PM|M\b|MIN|PHUT|P\b)?/g)) {
    const truoc = p.slice(Math.max(0, m.index - 40), m.index);
    // Thời lượng ("2h10m") và giờ lên máy bay, đóng cửa không phải giờ cất cánh.
    if (m[4] && !/^[AP]M$/.test(m[4])) continue;
    if (/(THOI GIAN BAY|DURATION|LEN MAY BAY|LEN TAU|BOARDING( TIME)?|DONG CUA|DONG QUAY|GATE CLOSES?|CHECK-?IN|CO MAT)[^\d\n]{0,14}$/.test(truoc) && !/BOARDING PASS[^\d\n]{0,14}$/.test(truoc)) continue;
    let g = Number(m[1]);
    if (m[4] === 'PM' && g < 12) g += 12;
    if (m[4] === 'AM' && g === 12) g = 0;
    ra.push({ tu: m.index, v: `${hai(g)}:${m[3]}` });
  }
  return ra;
}
/** Giờ viết liền kiểu hệ thống đặt vé ("0015 0805"). Chỉ dùng khi đoạn không có giờ nào viết bằng dấu hai chấm. */
const timGioLien = (p: string): Moc<string>[] => [...p.matchAll(/(?<![\w/.-])([01]\d|2[0-3])([0-5]\d)(?![\w/.-])/g)]
  .filter((m) => !/^20[2-4]\d$/.test(m[0])).map((m) => ({ tu: m.index, v: `${m[1]}:${m[2]}` }));

function timSanBay(goc: string, p: string): Moc<string>[] {
  const ra: Moc<string>[] = [];
  for (const m of goc.matchAll(/(?<![A-Za-zÀ-ỹ])([A-Z]{3})(?:\s?[-–→>/]?\s?([A-Z]{3}))?(?![A-Za-zÀ-ỹ])/g)) {
    if (SAN_BAY[m[1]]) ra.push({ tu: m.index, v: m[1] });
    if (m[2] && SAN_BAY[m[2]]) ra.push({ tu: m.index + m[0].length - 3, v: m[2] });
  }
  for (const [ma, [, ten]] of Object.entries(SAN_BAY)) for (const t of ten) {
    for (let i = p.indexOf(t); i >= 0; i = p.indexOf(t, i + t.length)) if (!/[A-Z]/.test(p[i - 1] ?? ' ') && !/[A-Z]/.test(p[i + t.length] ?? ' ')) ra.push({ tu: i, v: ma });
  }
  // Bộ đọc ảnh hay hụt chữ cuối khi hai cột dính nhau: "Hồ Chí Min08:20".
  for (const m of p.matchAll(/HO CHI MI/g)) ra.push({ tu: m.index, v: 'SGN' });
  return ra.sort((a, b) => a.tu - b.tu).filter((x, i, ds) => !i || ds[i - 1].v !== x.v);
}
const tenSanBay = (ma: string) => `${SAN_BAY[ma][0]} (${ma})`;

function timChuyen(p: string): (Moc<string> & { den: number; hang: string })[] {
  const ra: (Moc<string> & { den: number; hang: string })[] = [];
  const ma = Object.keys(HANG).join('|');
  const them = (m: RegExpMatchArray) => {
    const tu = m.index! + m[0].length - m[0].trimStart().length + (m[3]?.length ?? 0);
    if (!ra.some((x) => Math.abs(x.tu - tu) < 3)) ra.push({ tu, den: m.index! + m[0].length, v: `${m[1]}${Number(m[2])}`, hang: m[1] });
  };
  for (const m of p.matchAll(new RegExp(`(?<![A-Z0-9])(${ma})-?(\\d{2,4})(?![\\dA-Z])`, 'g'))) them(m);
  for (const m of p.matchAll(new RegExp(`(?<![A-Z0-9])(${HANG_TRONG_NUOC})\\s(\\d{2,4})(?![\\dA-Z:/.,]|\\s?(?:KG|D\\b|VND))`, 'g'))) them(m);
  for (const m of p.matchAll(new RegExp(`(?<=(?:FLIGHT|CHUYEN BAY|SO HIEU)[^\\n]{0,20})(?<![A-Z0-9])(${ma})\\s(\\d{2,4})(?![\\dA-Z:/])`, 'g'))) them(m);
  return ra.sort((a, b) => a.tu - b.tu);
}

type Nhap = Omit<ChangBay, 'arriveDate' | 'arriveTime'> & { arriveDate?: string; arriveTime?: string; dem: boolean };

function docDoan(goc: string, p: string, homNay: string): Omit<Nhap, 'flightNo'> {
  const ngay = timNgay(p, homNay);
  let gio = timGio(p);
  if (!gio.length) gio = timGioLien(p);
  const sb = timSanBay(goc, p);
  const di = sb[0]?.v;
  const den = sb.find((x) => x.v !== di)?.v;
  const departDate = ngay[0]?.v ?? '';
  const departTime = gio[0]?.v ?? '';
  const arriveTime = gio[1]?.v;
  let arriveDate = ngay.find((x) => x.v > departDate && x.v <= congNgay(departDate || homNay, 2))?.v;
  const congMot = !!arriveTime && /^.{0,14}\(?\+\s?1\b/.test(p.slice(gio[1].tu));
  const dem = !arriveDate && !!departDate && !!arriveTime && (congMot || (arriveTime < departTime && !ngay.slice(1).some((x) => x.v === departDate)));
  if (dem) arriveDate = congNgay(departDate, 1);
  return { from: di ? tenSanBay(di) : '', to: den ? tenSanBay(den) : '', departDate, departTime, ...(arriveTime ? { arriveTime, arriveDate: arriveDate || departDate } : {}), dem: dem && !congMot };
}
const diem = (c: Omit<Nhap, 'flightNo'>) => +!!c.from + +!!c.to + +!!c.departDate + +!!c.departTime + +!!c.arriveTime;

function docChuyen(goc: string, p: string, homNay: string): { chuyen: Nhap[]; khoDoc: boolean } {
  const so = timChuyen(p);
  if (!so.length) return { chuyen: [], khoDoc: false };
  // Bỏ chính số hiệu ra khỏi đoạn để "VN1505" không bị hiểu là 15:05.
  const doc = (tu: number, den: number) => {
    let g = goc.slice(tu, den);
    let q = p.slice(tu, den);
    for (const s of so) if (s.tu >= tu && s.den <= den) {
      const trong = ' '.repeat(s.den - s.tu);
      g = g.slice(0, s.tu - tu) + trong + g.slice(s.den - tu);
      q = q.slice(0, s.tu - tu) + trong + q.slice(s.den - tu);
    }
    return docDoan(g, q, homNay);
  };
  const dauDong = (i: number) => p.lastIndexOf('\n', i - 1) + 1;
  const cuoiDong = (i: number) => { const k = p.indexOf('\n', i); return k < 0 ? p.length : k; };
  // Ô "số hiệu" canh giữa một hàng bảng nhiều dòng: thông tin nằm cả dòng trên lẫn dòng dưới, chia đôi khoảng cách giữa hai số hiệu.
  const dongSo = so.map((s) => p.slice(0, s.tu).split('\n').length - 1);
  const dauDongSo = [0, ...[...p.matchAll(/\n/g)].map((m) => m.index + 1), p.length];
  const nua = (i: number) => {
    const cach = so.length > 1 ? Math.min(...dongSo.slice(1).map((d, k) => d - dongSo[k]).filter((d) => d > 0), 12) : 12;
    const tren = Math.max(i ? dongSo[i - 1] + 1 : 0, dongSo[i] - Math.floor((cach - 1) / 2));
    return doc(dauDongSo[tren], dauDongSo[Math.min(dauDongSo.length - 1, dongSo[i] + Math.ceil((cach - 1) / 2) + (cach % 2 ? 1 : 0))]);
  };
  // Mỗi mẫu vé đặt giờ và nơi đi ở chỗ khác nhau so với số hiệu: cùng dòng, bên dưới, hoặc bên trên. Chọn cách ra đủ thông tin nhất cho cả vé.
  const cach = [
    so.map((s) => doc(dauDong(s.tu), cuoiDong(s.den))),
    so.map((_, i) => nua(i)),
    so.map((s, i) => doc(dauDong(s.tu), so[i + 1] ? Math.max(s.den, dauDong(so[i + 1].tu)) : p.length)),
    so.map((s, i) => doc(i ? cuoiDong(so[i - 1].den) : 0, cuoiDong(s.den))),
    so.map((s, i) => doc(s.tu, so[i + 1]?.tu ?? p.length)),
    ...(so.length === 1 ? [[doc(0, p.length)]] : []),
  ];
  const tong = cach.map((c) => c.reduce((a, x) => a + diem(x), 0));
  const cao = Math.max(...tong);
  const chon = cach[tong.indexOf(cao)];
  // Hai cách đọc cùng đủ nhưng ra ngày, giờ hoặc nơi bay khác nhau: máy không chắc, phải nhắc sale đối chiếu.
  const goi = (c: (typeof cach)[number]) => c.map((x) => [x.from, x.to, x.departDate, x.departTime].join()).join('|');
  const khoDoc = cach.some((c, i) => tong[i] === cao && goi(c) !== goi(chon));
  const ra: Nhap[] = [];
  so.forEach((s, i) => {
    const c = { flightNo: s.v, ...chon[i] };
    // Vé nhiều khách nhắc lại cùng chuyến nhiều lần: giữ bản đủ nhất.
    const k = ra.findIndex((x) => x.flightNo === c.flightNo && (!x.departDate || !c.departDate || x.departDate === c.departDate));
    if (k < 0) ra.push(c);
    else if (diem(c) > diem(ra[k])) ra[k] = c;
  });
  return { chuyen: ra, khoDoc };
}

const NHAN_MA = /MA DAT (?:CHO|VE)|MA (?:XAC NHAN|GIU) (?:CHO|DAT CHO)|MA PNR|\bPNR\b|RESERVATION (?:NUMBER|CODE|NO)|BOOKING (?:REFERENCE|REF|CODE|NUMBER|NO)\b|CONFIRMATION (?:CODE|NUMBER)|RECORD LOCATOR|AIRLINE REF(?:ERENCE)?/g;
const KHONG_PHAI_MA = new Set('NUMBER TICKET FLIGHT STATUS DEPART ARRIVE RETURN ADULTS NGUYEN DANANG SAIGON THUONG TRUONG PHUONG KHUONG AIRWAY TRAVEL PLEASE BEFORE CHUYEN HANOI0 AMOUNT AGENCY PASSEN'.split(' '));

function laMa(t: string, p: string) {
  return /^[A-Z0-9]{6}$/.test(t) && /[A-Z]/.test(t) && !KHONG_PHAI_MA.has(t) && !new RegExp(`^(${Object.keys(HANG).join('|')})\\d{4}$`).test(t) && !timNgay(t, '2026-01-01').length && !p.includes(`${t}@`);
}
function timMa(goc: string, p: string): string[] {
  const ra = new Set<string>();
  const dong = goc.split('\n');
  dong.forEach((d, i) => {
    // Bảng Excel / Word: cột có tiêu đề "Mã đặt chỗ" thì lấy mọi dòng bên dưới, để phát hiện file gộp nhiều vé.
    const cot = d.split('\t').findIndex((o) => { NHAN_MA.lastIndex = 0; return NHAN_MA.test(phang(o)); });
    if (cot < 0 || !d.includes('\t')) return;
    for (const x of dong.slice(i + 1)) { const o = x.split('\t')[cot]?.trim().toUpperCase(); if (o && laMa(o, p)) ra.add(o); }
  });
  for (const m of p.matchAll(NHAN_MA)) {
    const sau = goc.slice(m.index + m[0].length, m.index + m[0].length + 110).split('\n').slice(0, 3).join('\n');
    const t = [...sau.matchAll(/(?<![A-Za-zÀ-ỹ0-9])[A-Z0-9]{6}(?![A-Za-zÀ-ỹ0-9])/g)].map((x) => x[0]).find((x) => laMa(x, p));
    if (t) ra.add(t);
  }
  return [...ra];
}

const DANH_XUNG = 'MR|MRS|MS|MSTR|MISS|MDM|CHD|INF|ADT|ONG|BA|CO|ANH|CHI|BE TRAI|BE GAI|EM BE|TRE EM|NGUOI LON|ADULT|CHILD|INFANT';
const KHONG_PHAI_TEN = /AIRLINE|AIRWAY|VIETJET|HANH LY|HANH KHACH|PASSENGER|CHUYEN BAY|FLIGHT|BOARDING|TICKET|BOOKING|DAT CHO|HANH TRINH|ITINERARY|DEPART|ARRIV|KHOI HANH|SAN BAY|AIRPORT|TERMINAL|NHA GA|HANG GHE|PHO THONG|ECONOMY|THONG TIN|GHI CHU|LUU Y|TONG|VE DIEN TU|SO VE|HO CHI MINH|HA NOI|DA NANG|PHU QUOC|NHA TRANG|BANGKOK|DICH VU|SERVICE|DEN\b|NGAY|GIO\b|LOAI|QUOC TICH|SEAT|GATE|DATE|CLASS|NAME|HO TEN|HO VA TEN|LICH BAY|XAC NHAN/;

/** Trả tên sạch nếu ô này là họ tên người, ngược lại null. `chatChe`: chỉ nhận tên viết hoa toàn bộ. */
function laTen(o: string, chatChe: boolean): string | null {
  let s = o.trim().replace(/^(?:\d{1,2}\s*[.)]\s*|[•*-]\s*)/, '').replace(/\([^)]*\)/g, ' ').trim();
  s = s.split(/\s*,\s*/).length === 2 && !new RegExp(`^(${DANH_XUNG})\\b`).test(phang(s.split(/\s*,\s*/)[1])) ? s.replace(',', ' ') : s.split(',')[0];
  const cat = (re: RegExp) => { const m = re.exec(phang(s)); if (m) s = (s.slice(0, m.index) + s.slice(m.index + m[0].length)).trim(); };
  cat(/^(MR|MRS|MS|MSTR|MISS|MDM|ONG|BA)[.\s]+/);
  cat(/[\s/]+(MR|MRS|MS|MSTR|MISS|MDM|CHD|INF|ADT|ADULT|CHILD|INFANT)\.?$/);
  s = s.replace('/', ' ').replace(/\s+/g, ' ').trim();
  const p = phang(s);
  if (!/^[A-Z]+(?: [A-Z]+){1,7}$/.test(p) || KHONG_PHAI_TEN.test(p) || s.length > 60) return null;
  if (chatChe ? s !== s.toLocaleUpperCase('vi') : !s.split(' ').every((t) => t[0] === t[0].toLocaleUpperCase('vi'))) return null;
  return s.toLocaleUpperCase('vi');
}

function timKhach(goc: string): { khach: HanhKhachBay[]; dong: Set<number> } {
  const dong = goc.split('\n');
  const khach: HanhKhachBay[] = [];
  const cua = new Set<number>();
  const them = (ten: string, i: number) => {
    cua.add(i);
    const soVe = /(?<!\d)(\d{3})[ -]?(\d{10})(?!\d)/.exec(dong[i]);
    const co = khach.find((k) => phang(k.name) === phang(ten));
    if (co) { if (soVe) co.ticketNo ??= soVe[1] + soVe[2]; return; }
    khach.push({ name: ten, ...(soVe ? { ticketNo: soVe[1] + soVe[2] } : {}) });
  };
  let duoiTieuDe = 0;
  let daCo = false;
  dong.forEach((d, i) => {
    const o = d.split(/\t|\s{2,}|\|/).map((x) => x.trim()).filter(Boolean);
    // NGUYEN/THI HOA MS
    for (const m of d.matchAll(/(?<![A-Z/])([A-Z]{2,20})\s?\/\s?([A-Z]{2,}(?: [A-Z]{1,})*)(?![a-z/])/g)) {
      // OCR hay dính danh xưng vào tên ("HOAMS"); tiếng Việt không có chữ nào kết thúc bằng MR, MS, MRS.
      const ten = laTen(`${m[1]} ${m[2].replace(/([A-Z]{2,})(MRS|MR|MS)$/, '$1 $2')}`, true);
      if (ten && !SAN_BAY[m[1]]) them(ten, i);
    }
    // "Hành khách: ..." và "NGUYEN VAN A, Ông"
    for (const x of o) {
      if (/[A-Z]{2}\s?\/\s?[A-Z]{2}/.test(x) && cua.has(i)) continue; // Đã lấy ở dạng HỌ/TÊN
      const nhan = /^(?:\d\.\s*)?(?:TEN )?(?:HANH KHACH|HO (?:VA )?TEN|PASSENGER(?: NAME)?|NAME|TEN KHACH|KHACH HANG)(?: ?\([^)]*\)| ?\/ ?[A-Z ]+)?\s*\d{0,2}\s*[:：]\s*(?=\S)/.exec(phang(x));
      const ten = nhan ? laTen(x.slice(nhan[0].length), false) : new RegExp(`(?:,\\s*|\\()(${DANH_XUNG})\\b\\.?\\)?$|^(MR|MRS|MS|MSTR|MISS)[. ]`).test(phang(x)) ? laTen(x, false) : null;
      if (ten) them(ten, i);
    }
    // Các dòng dưới tiêu đề "Hành khách", cả dạng danh sách lẫn dạng bảng.
    const tieuDe = /HANH KHACH|PASSENGER|HO (VA )?TEN|TEN KHACH/.test(phang(d));
    if (tieuDe) { duoiTieuDe = 4; daCo = false; return; }
    if (duoiTieuDe > 0 && o.length) {
      const ten = o.slice(0, 4).map((x) => laTen(x, !d.includes('\t'))).find(Boolean);
      if (ten) { them(ten, i); daCo = true; duoiTieuDe = 4; }
      else duoiTieuDe = daCo ? 0 : duoiTieuDe - 1;
    }
  });
  const soVe = [...new Set([...goc.matchAll(/(?<!\d)(\d{3})[ -]?(\d{10})(?!\d)/g)].map((m) => m[1] + m[2]))];
  if (soVe.length === khach.length && khach.every((k) => !k.ticketNo)) khach.forEach((k, i) => (k.ticketNo = soVe[i]));
  return { khach, dong: cua };
}

function timHanhLy(goc: string): string | null {
  for (const d of goc.split('\n')) {
    const m = /(?:HANH LY|BAGGAGE)[^\t:]{0,30}[:\t]\s*/.exec(phang(d));
    if (m && /\d\s*(KG|KIEN|PC)/.test(phang(d.slice(m.index)))) return d.slice(m.index + m[0].length).replace(/\s+/g, ' ').trim().slice(0, 200);
  }
  return null;
}

/** Chữ → vé. Không phải vé máy bay, hoặc file gộp vé của nhiều khách, thì trả lý do để báo sale. */
export function docVe(chu: string, homNay: string): KetQuaDocVe | LoiDocVe {
  const goc = chu.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u00a0\u2000-\u200a]/g, ' ').slice(0, 60_000);
  if (goc.replace(/[^\p{L}\p{N}]/gu, '').length < 15) return { loi: 'Không đọc được chữ nào. Bạn dùng ảnh chụp màn hình rõ nét, hoặc file PDF gốc của hãng nhé' };
  const p = phang(goc);
  const ma = timMa(goc, p);
  const { khach, dong } = timKhach(goc);
  // Bỏ dòng tên khách khi tìm chuyến bay: tên người trùng tên thành phố (Vinh, Huệ) và số vé dễ bị hiểu nhầm. Dòng có số hiệu chuyến thì giữ.
  let vt = 0;
  const cat = goc.split('\n').map((d, i) => { const q = p.slice(vt, vt + d.length); vt += d.length + 1; return dong.has(i) && !timChuyen(q).length ? '' : d; }).join('\n');
  const { chuyen, khoDoc } = docChuyen(cat, phang(cat), homNay);
  const veBay = /\bBAY\b|FLIGHT|AIRLINE|AIRWAYS|BOARDING|HANG KHONG|VIETJET|E-?TICKET/.test(p);
  const diemVe = (ma.length ? 2 : 0) + (chuyen.length ? 2 : 0) + (khach.length ? 1 : 0) + (veBay ? 1 : 0);
  if (diemVe < 4 || (!ma.length && !khach.length)) {
    if (chuyen.length) return { loi: 'Đây giống lịch bay của chương trình tour, không phải vé: không thấy mã đặt chỗ và tên hành khách. Bạn gửi đúng vé hãng đã xuất nhé' };
    return { loi: 'Đây không giống vé máy bay: không thấy mã đặt chỗ, số hiệu chuyến bay hay tên hành khách. Bạn kiểm tra lại đúng file chưa nhé' };
  }
  if (khach.length > 50 || chuyen.length > 8) return { loi: 'File có quá nhiều hành khách hoặc chuyến bay (tối đa 50 khách, 8 chuyến). Bạn tách riêng từng vé nhé' };
  if (ma.length > 2) return { loi: `File có ${ma.length} mã đặt chỗ khác nhau, có thể là vé của nhiều khách. Bạn tách riêng vé của khách này để không gửi nhầm nhé` };

  const canhBao: string[] = [];
  if (ma.length === 2) canhBao.push(`Vé có 2 mã đặt chỗ: ${ma.join(', ')}. Kiểm tra đúng mã của hãng, và file không lẫn vé của khách khác`);
  if (khoDoc) canhBao.push('Bố cục vé này khó đọc, máy có thể ghép nhầm ngày giờ hoặc nơi bay giữa các chuyến. Bạn đối chiếu kỹ từng chuyến nhé');
  if (chuyen.some((c) => c.dem)) canhBao.push('Giờ hạ cánh sớm hơn giờ cất cánh nên máy hiểu là hạ cánh ngày hôm sau, bạn kiểm tra lại nhé');
  if (chuyen.some((c) => c.departDate && c.departDate < homNay)) canhBao.push('Ngày bay đã qua');
  const hang = [...new Set(timChuyen(p).map((c) => HANG[c.hang]))];
  if (!hang.length) { const h = Object.values(HANG).find((x) => p.includes(phang(x))); if (h) hang.push(h); else if (p.includes('VIETJET')) hang.push(HANG.VJ); }
  if (hang.length > 1) canhBao.push(`Vé có nhiều hãng: ${hang.join(', ')}`);
  const ve = chuanHoaVe({
    airline: hang[0] ?? '', pnr: ma[0] ?? '', passengers: khach,
    flights: chuyen.length ? chuyen.map(({ dem: _, ...c }) => c) : [{ flightNo: '', from: '', to: '', departDate: '', departTime: '' }],
    baggage: timHanhLy(goc), note: null,
  });
  return { ve, thieu: loiVe(ve), canhBao };
}

/** Link tải thẳng file từ link chia sẻ Google Docs / Sheets / Drive, OneDrive, Dropbox. Link khác giữ nguyên. */
export function linkTaiVe(u: URL): URL {
  const h = u.hostname;
  const id = /\/d\/([\w-]{20,})/.exec(u.pathname)?.[1] ?? (h === 'drive.google.com' ? u.searchParams.get('id') : null);
  if (h === 'docs.google.com' && id) {
    if (u.pathname.startsWith('/document/')) return new URL(`https://docs.google.com/document/d/${id}/export?format=docx`);
    if (u.pathname.startsWith('/spreadsheets/')) return new URL(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`);
  }
  if (h === 'drive.google.com' && id && /^[\w-]+$/.test(id)) return new URL(`https://drive.google.com/uc?export=download&id=${id}`);
  const v = new URL(u);
  if (h.endsWith('.sharepoint.com') || h === '1drv.ms' || h === 'onedrive.live.com') v.searchParams.set('download', '1');
  if (h === 'www.dropbox.com') v.searchParams.set('dl', '1');
  return v;
}
