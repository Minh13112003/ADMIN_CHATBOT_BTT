import { useId } from 'react';

/*
 * Trang trí cho mục đang chọn (tab bên trái và thẻ khách đang mở), chủ dự án chốt 2026-12-04
 * theo bản thử "Phòng thử giao diện". Mỗi chủ đề một nhóm; CSS ở seasons.css chỉ hiện nhóm của
 * chủ đề đang dùng. Mùa đông chỉ dùng ::before/::after (tuyết phủ, băng rủ) nên không có nhóm ở đây.
 * Chỉ để trang trí: aria-hidden, không nhận chuột.
 */

const CANH = 'M0 0C-11-7-12-24 0-31 12-24 11-7 0 0Z';
const MAU_LOGO = ['#e8242c', '#f7a21b', '#fcc419', '#8dc63f', '#2e9e48', '#1f4fa0', '#6b3fa0', '#d6218f'];
const LA_PHONG = 'M12 2L13.5 6.5L17 5L16 9L21 9L18 12L20 15L15 14.5L14 19L12.6 16L12.6 22L11.4 22L11.4 16L10 19L9 14.5L4 15L6 12L3 9L8 9L7 5L10.5 6.5Z';

const Canh = ({ c }: { c: string }) => (
  <svg viewBox="-12 -32 24 34"><path d={CANH} fill={c} /></svg>
);
const La = ({ c }: { c: string }) => (
  <svg viewBox="0 0 24 24"><path d={LA_PHONG} fill={c} /></svg>
);
const Mai = ({ c }: { c: string }) => (
  <svg viewBox="-7 -7 14 14">
    <g fill={c} stroke="#c98a10" strokeWidth=".5">
      <circle cy="-3.6" r="2.8" /><circle cx="3.4" cy="-1.1" r="2.8" /><circle cx="2.1" cy="2.9" r="2.8" /><circle cx="-2.1" cy="2.9" r="2.8" /><circle cx="-3.4" cy="-1.1" r="2.8" />
    </g>
    <circle r="1.4" fill="#c8102e" />
  </svg>
);
const Sao = () => (
  <svg viewBox="0 0 10 10"><path d="M5 0C5.6 3.4 6.6 4.4 10 5 6.6 5.6 5.6 6.6 5 10 4.4 6.6 3.4 5.6 0 5 3.4 4.4 4.4 3.4 5 0Z" fill="#ffe08a" stroke="#d9a520" strokeWidth=".3" /></svg>
);

export function TrangTriChon() {
  const id = useId().replace(/:/g, '');
  return (
    <span className="tt" aria-hidden="true">
      <span className="g-mac">
        <i className="sang" />
        <i className="hoa">
          <svg viewBox="-33 -33 66 66">
            {MAU_LOGO.map((c, i) => <path key={c} transform={`rotate(${i * 45})`} d={CANH} fill={c} stroke="#fff" strokeWidth="2" />)}
            <circle r="11" fill="#fff" />
            <circle r="5" fill="#d0021b" />
          </svg>
        </i>
        <i className="bay">
          <svg viewBox="0 0 24 24"><path transform="rotate(90 12 12)" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill="#1f4fa0" /></svg>
        </i>
        <i className="thap">
          <svg viewBox="0 0 14 20">
            <path d="M5 8.5h4l1 11H4z" fill="#d7dbe3" stroke="#8a8e98" strokeWidth=".5" />
            <path d="M1.5 5h11L11 8.6H3z" fill="#1f4fa0" />
            <rect x="3" y="5.6" width="8" height="1.6" fill="#bfe3ff" />
            <rect x="4" y="3.4" width="6" height="1.6" rx=".5" fill="#8a8e98" />
            <path d="M7 3.4V1.4" stroke="#8a8e98" strokeWidth=".8" />
            <circle className="den" cx="7" cy="1.2" r="1.1" fill="#e8242c" />
          </svg>
        </i>
        <i className="dua">
          <svg viewBox="0 0 16 20">
            <path d="M8 19.5C8.6 14 9 10.5 8 7" stroke="#9c5a33" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            <path d="M8 7C5 4 2 5 1 7 3 6 5 6 8 7ZM8 7C11 4 14 5 15 7 13 6 11 6 8 7ZM8 7C7.5 3 9 1 11.5 1 9.5 2.5 8.6 4.5 8 7ZM8 7C6 4 4 2 2 2.6 4 3.5 6 5 8 7Z" fill="#2e9e48" />
            <circle cx="7.4" cy="7.8" r="1" fill="#6b3f1d" />
            <circle cx="8.8" cy="8" r="1" fill="#6b3f1d" />
          </svg>
        </i>
        <i className="xe">
          {/* Xe buýt quay đầu sang trái, chạy ngược chiều máy bay */}
          <svg viewBox="0 0 24 13">
            <rect x="1" y="1" width="22" height="9" rx="2.5" fill="#f7a21b" stroke="#c46f0a" strokeWidth=".6" />
            <path d="M1.6 3.2h3.4v3.6H1.4z" fill="#bfe3ff" />
            <g fill="#bfe3ff">
              <rect x="6.5" y="2.6" width="3.6" height="3" rx=".5" /><rect x="11" y="2.6" width="3.6" height="3" rx=".5" /><rect x="15.5" y="2.6" width="3.6" height="3" rx=".5" /><rect x="20" y="2.6" width="2.2" height="3" rx=".5" />
            </g>
            <rect x="1" y="7" width="22" height="1.2" fill="#d0021b" />
            <circle cx="1.9" cy="8.9" r=".7" fill="#fff3a0" />
            <g fill="#2b2b36"><circle cx="6" cy="10.5" r="2" /><circle cx="18" cy="10.5" r="2" /></g>
            <g fill="#cfd3da"><circle cx="6" cy="10.5" r=".8" /><circle cx="18" cy="10.5" r=".8" /></g>
          </svg>
        </i>
        <i className="roi r1"><Canh c="#f7a21b" /></i>
        <i className="roi r2"><Canh c="#8dc63f" /></i>
        <i className="roi r3"><Canh c="#1f4fa0" /></i>
      </span>

      <span className="g-thu">
        <i className="sang" />
        <i className="day">
          <svg preserveAspectRatio="none">
            <defs>
              <pattern id={`day-la-${id}`} width="28" height="12" patternUnits="userSpaceOnUse">
                <path d="M0 6C7 2 14 10 28 6" fill="none" stroke="#7a4a26" strokeWidth=".9" />
                <path d="M7 4.5C5 1 8-.5 10 1 10 3 9 4.5 7 4.5Z" fill="#d9622b" />
                <path d="M20 8C22 11.5 19 12.5 17 11 17 9 18 7.8 20 8Z" fill="#e8a83a" />
              </pattern>
            </defs>
            <rect width="100%" height="12" fill={`url(#day-la-${id})`} />
          </svg>
        </i>
        <i className="hat">
          <svg viewBox="0 0 14 16">
            <path d="M7 0V3" stroke="#5a3418" strokeWidth="1.3" strokeLinecap="round" />
            <ellipse cx="7" cy="9.5" rx="4.6" ry="5.8" fill="#b97a3e" />
            <path d="M1.5 6C1.5 2.8 12.5 2.8 12.5 6Z" fill="#6b3f1d" />
            <path d="M5 8C4.5 10 5 12 6 13" stroke="#e0b07a" strokeWidth=".8" fill="none" />
          </svg>
        </i>
        <i className="roi r1"><La c="#d9622b" /></i>
        <i className="roi r2"><La c="#e8a83a" /></i>
        <i className="roi r3"><La c="#b8322a" /></i>
      </span>

      <span className="g-tet">
        <i className="sang" />
        <i className="phao">
          <svg viewBox="0 0 12 40">
            <path d="M6 0V36" stroke="#b8860b" strokeWidth="1" />
            <g fill="#c8102e" stroke="#8a0016" strokeWidth=".4">
              <rect x="1" y="4" width="5" height="7" rx="1" /><rect x="6" y="10" width="5" height="7" rx="1" /><rect x="1" y="16" width="5" height="7" rx="1" /><rect x="6" y="22" width="5" height="7" rx="1" /><rect x="1" y="28" width="5" height="7" rx="1" />
            </g>
            <g fill="#ffc72c">
              <rect x="1" y="5.5" width="5" height="1" /><rect x="6" y="11.5" width="5" height="1" /><rect x="1" y="17.5" width="5" height="1" /><rect x="6" y="23.5" width="5" height="1" /><rect x="1" y="29.5" width="5" height="1" />
            </g>
            <path d="M6 36l-2 4M6 36l2 4M6 36v4" stroke="#ffc72c" strokeWidth=".9" strokeLinecap="round" />
          </svg>
        </i>
        <i className="lixi">
          <svg viewBox="0 0 16 20">
            <rect x=".5" y=".5" width="15" height="19" rx="2" fill="#c8102e" stroke="#9e001f" />
            <path d="M.8 5L8 9.5 15.2 5" fill="none" stroke="#ffc72c" strokeWidth=".9" />
            <circle cx="8" cy="13" r="3" fill="#ffc72c" />
            <rect x="6.9" y="11.9" width="2.2" height="2.2" fill="#c8102e" />
          </svg>
        </i>
        <i className="sao s1"><Sao /></i>
        <i className="sao s2"><Sao /></i>
        <i className="sao s3"><Sao /></i>
        <i className="sao s4"><Sao /></i>
        <i className="roi r1"><Mai c="#ffd23f" /></i>
        <i className="roi r2"><Mai c="#f78fb3" /></i>
        <i className="roi r3"><Mai c="#ffc72c" /></i>
      </span>
    </span>
  );
}
