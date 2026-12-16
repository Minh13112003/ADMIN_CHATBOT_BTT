import { useEffect, useRef, useState, type Dispatch, type ReactNode, type RefObject, type SetStateAction } from 'react';
import useSWR from 'swr';
import { Modal, inputClass, ErrorText, useThongBao } from '@/components/ui';
import { api, fetcher, loiCua, post, postForm } from '@/lib/api';
import { chuCuaHtml, chuSangHtml, lamSachHtml, maHoa, moTaTuDong, tachKhoi, type KhoiGui } from '@/lib/html-bai';
import { BIEN_MAU, DOAN_HAY_DUNG, MAU_BAI, choConTrong, thayBien, type Mau } from '@/lib/mau-bai-viet';
import type { Me } from '@/lib/types';

const TIEU_DE_TOI_DA = 150;
const TAC_GIA_TOI_DA = 50;
const MO_TA_TOI_DA = 300;
const NUT_TOI_DA = 50;
const SO_KHOI_TOI_DA = 30;
const KHOI_CHU_TOI_DA = 5000;
const ANH_TOI_DA_MB = 10;
const EMOJI = ['😀', '😍', '🥰', '😎', '🤩', '👍', '👏', '🙏', '❤️', '🔥', '⭐', '✨', '🎉', '🎁', '✈️', '🏖️', '🏝️', '⛰️', '🌸', '🍜', '📍', '📅', '💰', '📞'];

/** Nội dung bài đọc từ Zalo để sửa (`GET /broadcasts/articles/:id/edit`). */
type BaiDeSua = { title: string; author: string; description: string; coverUrl: string; blocks: KhoiGui[]; khongHoTro: string[]; matDinhDang: boolean };

type KetQua = { token: string | null; trangThai: 'dang-xu-ly' | 'xong' | 'qua-lau'; id: string | null; xuatBan: boolean };

const laHttps = (v: string) => {
  try {
    return new URL(v.trim()).protocol === 'https:';
  } catch {
    return false;
  }
};

/** Tải một ảnh lên máy chủ, trả link công khai (Zalo không có API tải ảnh bài viết). */
async function taiAnh(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Chỉ chọn được file ảnh');
  if (file.size > ANH_TOI_DA_MB * 1024 * 1024) throw new Error(`Ảnh tối đa ${ANH_TOI_DA_MB} MB`);
  const f = new FormData();
  f.append('image', file);
  const r = await postForm<{ url: string }>('/broadcasts/articles/images', f);
  return r.url;
}

/**
 * Soạn bài viết Zalo (2026-12-09, làm lại theo trang soạn bài của Zalo OA): một trang phủ kín màn hình gồm ảnh đại diện
 * (tải ảnh lên), tiêu đề, tác giả, mô tả, nội dung có định dạng (đậm, nghiêng, gạch chân, trích dẫn, biểu tượng cảm xúc,
 * chèn ảnh) và nút thao tác (thành dòng link cuối bài vì API Zalo không có nút). Cột phải: mẫu có sẵn và Điền nhanh.
 * "Lưu nháp" tạo bài ẩn; "Xuất bản" (chỉ admin, admin phòng) tạo rồi cho hiện. Video, thẻ sản phẩm, biểu mẫu, hộp quà
 * chưa có API nên thêm trên web Zalo OA. Chưa chạy với OA thật.
 */
export default function SoanBaiViet({ onClose, onDaTao, suaId }: { onClose: () => void; onDaTao: () => void; suaId?: string }) {
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  // Sửa bài (2026-12-09): đọc nội dung bài trên Zalo rồi điền vào cùng khung soạn.
  const { data: goc, error: loiGoc } = useSWR<BaiDeSua>(suaId ? `/broadcasts/articles/${encodeURIComponent(suaId)}/edit` : null, fetcher, { revalidateOnFocus: false, revalidateOnReconnect: false });
  const duocXuatBan = me?.role === 'ADMIN' || me?.role === 'DEPT_ADMIN';
  const [tieuDe, setTieuDe] = useState('');
  const [tacGia, setTacGia] = useState('');
  const [moTa, setMoTa] = useState('');
  const [bia, setBia] = useState('');
  const [dangTaiBia, setDangTaiBia] = useState(false);
  const [noiDung, setNoiDung] = useState('');
  const [chuNut, setChuNut] = useState('');
  const [linkNut, setLinkNut] = useState('');
  const [bien, setBien] = useState<Record<string, string>>({});
  const [mauDung, setMauDung] = useState<string | null>(null);
  const [mauCho, setMauCho] = useState<Mau | null>(null);
  const [xemTruoc, setXemTruoc] = useState(false);
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState<'' | 'nhap' | 'xuat'>('');
  const [kq, setKq] = useState<KetQua | null>(null);
  const [daLayTen, setDaLayTen] = useState(false);
  const khung = useRef<HTMLDivElement>(null);
  const [hopTB, thongBao] = useThongBao();

  useEffect(() => {
    if (me && !daLayTen && !tacGia) {
      setTacGia(me.fullName.slice(0, TAC_GIA_TOI_DA));
      setDaLayTen(true);
    }
  }, [me, daLayTen, tacGia]);

  useEffect(() => {
    if (!goc || goc.khongHoTro.length) return;
    setTieuDe(goc.title);
    setTacGia(goc.author);
    setDaLayTen(true);
    setMoTa(goc.description);
    setBia(goc.coverUrl);
    const html = goc.blocks
      .map((k) => (k.type === 'image' ? (laHttps(k.url) ? `<p><img src="${maHoa(k.url).replace(/"/g, '&quot;')}" alt=""></p>` : '') : lamSachHtml(k.content)))
      .join('');
    if (khung.current) khung.current.innerHTML = html;
    setNoiDung(html);
  }, [goc]);

  const T = (x: string) => thayBien(x, bien);
  // Giá trị điền vào HTML phải mã hoá, để "<" trong giá thành chữ chứ không thành thẻ.
  const bienHtml = Object.fromEntries(Object.entries(bien).map(([k, v]) => [k, maHoa(v)]));
  const TH = (html: string) => thayBien(html, bienHtml);
  const chuNoiDung = chuCuaHtml(noiDung);
  const trong = [...new Set([tieuDe, tacGia, moTa, chuNoiDung, chuNut].flatMap((x) => choConTrong(x, bien)))];

  const datNoiDung = (html: string) => {
    if (khung.current) khung.current.innerHTML = html;
    setNoiDung(html);
  };
  const apMau = (m: Mau) => {
    setMauDung(m.id);
    setTieuDe(m.tieuDe);
    setMoTa(m.moTa);
    // Ô ảnh trống trong mẫu bỏ qua: sale bấm nút ảnh để chèn đúng chỗ.
    datNoiDung(m.khoi.filter((k) => k.type === 'text').map((k) => chuSangHtml(k.value)).join(''));
    setLoi('');
  };
  const chonMau = (m: Mau) => {
    if (tieuDe.trim() || moTa.trim() || chuNoiDung.trim()) setMauCho(m);
    else apMau(m);
  };
  const themDoan = (chu: string) => datNoiDung((khung.current?.innerHTML ?? noiDung) + chuSangHtml(chu));

  const doiBia = async (file: File | undefined) => {
    if (!file) return;
    setDangTaiBia(true);
    setLoi('');
    try {
      setBia(await taiAnh(file));
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setDangTaiBia(false);
    }
  };

  /** Các khối gửi Zalo, đã thay chỗ trống; nút thao tác thành đoạn cuối bài. */
  const khungTam = () => {
    const tam = document.createElement('div');
    tam.innerHTML = TH(khung.current?.innerHTML ?? noiDung);
    return tam;
  };
  /** Mô tả gửi Zalo: sale nhập thì dùng, để trống thì lấy đoạn đầu nội dung (Zalo bắt buộc 1-300 ký tự). */
  const moTaGui = () => T(moTa).trim() || moTaTuDong(khungTam()) || T(tieuDe).trim();
  const dungKhoi = (): KhoiGui[] => {
    const khoi = tachKhoi(khungTam());
    if (chuNut.trim() && linkNut.trim()) khoi.push({ type: 'text', content: `<p><b>${maHoa(T(chuNut).trim())}</b>: ${maHoa(linkNut.trim())}</p>` });
    return khoi;
  };

  const kiemTra = (khoi: KhoiGui[]): string => {
    if (!laHttps(bia)) return 'Chọn ảnh đại diện cho bài';
    if (!T(tieuDe).trim()) return 'Nhập tiêu đề bài viết';
    if (!T(tacGia).trim()) return 'Nhập tên tác giả';
    if (T(tieuDe).length > TIEU_DE_TOI_DA || T(tacGia).length > TAC_GIA_TOI_DA || T(moTa).length > MO_TA_TOI_DA || T(chuNut).length > NUT_TOI_DA) return 'Có ô vượt giới hạn ký tự, rút ngắn lại nhé';
    if (!chuNut.trim() !== !linkNut.trim()) return 'Nút thao tác cần đủ cả chữ trên nút và đường dẫn';
    if (linkNut.trim() && !laHttps(linkNut)) return 'Đường dẫn của nút phải bắt đầu bằng https://';
    if (khoi.length === 0) return 'Nhập nội dung bài viết';
    if (khoi.length > SO_KHOI_TOI_DA) return `Bài quá nhiều ảnh: tối đa ${SO_KHOI_TOI_DA} phần (ảnh và đoạn chữ)`;
    if (khoi.some((k) => k.type === 'text' && k.content.length > KHOI_CHU_TOI_DA)) return 'Có đoạn chữ quá dài, chia nhỏ ra nhé';
    if (trong.length) return `Còn chỗ chưa điền: ${trong.join(' ')}. Điền ở ô Điền nhanh hoặc xoá chỗ đó khỏi bài.`;
    return '';
  };

  const gui = async (xuatBan: boolean) => {
    const khoi = dungKhoi();
    const l = kiemTra(khoi);
    if (l) return setLoi(l);
    setLoi('');
    setDangGui(xuatBan ? 'xuat' : 'nhap');
    const duLieu = { title: T(tieuDe).trim(), author: T(tacGia).trim(), description: moTaGui(), coverUrl: bia.trim(), blocks: khoi };
    if (suaId) {
      try {
        await api(`/broadcasts/articles/${encodeURIComponent(suaId)}`, { method: 'PUT', body: duLieu });
        onDaTao();
        onClose();
      } catch (e) {
        setLoi(loiCua(e));
        setDangGui('');
      }
      return;
    }
    try {
      const r = await post<{ token: string | null }>('/broadcasts/articles', {
        title: T(tieuDe).trim(),
        author: T(tacGia).trim(),
        description: moTaGui(),
        coverUrl: bia.trim(),
        blocks: khoi,
      });
      onDaTao();
      setKq({ token: r.token, trangThai: r.token ? 'dang-xu-ly' : 'qua-lau', id: null, xuatBan });
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setDangGui('');
    }
  };

  if (suaId && (!goc || goc.khongHoTro.length)) {
    return (
      <Modal title="Sửa bài viết Zalo" onClose={onClose} width={480} footer={<div className="flex w-full justify-end"><button type="button" onClick={onClose} className="btn btn-primary">Đóng</button></div>}>
        {loiGoc ? (
          <p role="alert" className="text-sm text-brand-text">Không đọc được bài từ Zalo: {loiCua(loiGoc)}</p>
        ) : goc ? (
          <p className="text-sm">Bài này có {goc.khongHoTro.join(', ')}. Trang này chưa sửa được các phần đó, lưu từ đây sẽ làm mất chúng, nên bạn sửa bài này trên web Zalo OA nhé.</p>
        ) : (
          <p role="status" className="text-sm text-muted">Đang tải nội dung bài từ Zalo...</p>
        )}
      </Modal>
    );
  }

  if (kq) return <KetQuaTao kq={kq} setKq={setKq} duocXuatBan={duocXuatBan} onClose={onClose} onDaTao={onDaTao} />;

  return (
    <Modal
      full
      title={suaId ? 'Sửa bài viết Zalo' : 'Soạn bài viết Zalo'}
      subtitle={suaId ? 'Lưu thay đổi giữ nguyên trạng thái bài: bài đang hiện thì khách thấy ngay bản mới, bài ẩn vẫn ẩn.' : duocXuatBan ? 'Lưu nháp: bài ẩn, khách chưa thấy. Xuất bản: bài hiện ngay và tính vào lượt xuất bản của OA.' : 'Bài lưu ở dạng nháp (ẩn), admin kiểm tra rồi xuất bản.'}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <button type="button" onClick={() => setXemTruoc(true)} className="btn btn-ghost lg:hidden">Xem trước</button>
          <div className="min-w-0 flex-1 px-2"><ErrorText>{loi}</ErrorText></div>
          <button type="button" onClick={onClose} className="btn btn-ghost">Huỷ</button>
          {suaId && <button type="button" onClick={() => void gui(false)} disabled={!!dangGui} className="btn btn-primary">{dangGui ? 'Đang lưu...' : 'Lưu thay đổi'}</button>}
          {!suaId && <button type="button" onClick={() => void gui(false)} disabled={!!dangGui} className={`btn ${duocXuatBan ? 'btn-secondary' : 'btn-primary'}`}>{dangGui === 'nhap' ? 'Đang lưu...' : 'Lưu nháp'}</button>}
          {!suaId && duocXuatBan && <button type="button" onClick={() => void gui(true)} disabled={!!dangGui} className="btn btn-primary">{dangGui === 'xuat' ? 'Đang xuất bản...' : 'Xuất bản'}</button>}
        </div>
      }
    >
      <div className="mx-auto grid w-full max-w-[1400px] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-5 rounded-xl border border-line bg-surface p-6 max-sm:p-4">
          <O ten="Ảnh đại diện" batBuoc>
            <AnhDaiDien url={bia} dangTai={dangTaiBia} onChon={(f) => void doiBia(f)} onXoa={() => setBia('')} />
          </O>
          <O ten="Tiêu đề" batBuoc>
            <ODem value={tieuDe} onChange={setTieuDe} toiDa={TIEU_DE_TOI_DA} dem={T(tieuDe).length} placeholder="Nhập tiêu đề" />
          </O>
          <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <O ten="Tác giả" batBuoc>
              <ODem value={tacGia} onChange={setTacGia} toiDa={TAC_GIA_TOI_DA} dem={T(tacGia).length} placeholder="Tên tác giả" />
            </O>
            <O ten="Mô tả ngắn" ghiChu="Chỉ hiện ở thẻ gửi khách, không hiện trong bài.">
              <ODem value={moTa} onChange={setMoTa} toiDa={MO_TA_TOI_DA} dem={T(moTa).length} placeholder="Để trống thì lấy đoạn đầu nội dung" />
            </O>
          </div>
          <O ten="Nội dung" batBuoc>
            {goc?.matDinhDang && <p role="status" className="rounded-lg bg-brand-faint px-3 py-2 text-xs text-brand-text">Bài có định dạng trang này chưa hỗ trợ (link, cỡ chữ, màu chữ...). Lưu thay đổi sẽ chỉ giữ chữ đậm, nghiêng, gạch chân và trích dẫn.</p>}
            <KhungNoiDung khung={khung} onDoi={setNoiDung} onLoi={setLoi} onChuaHoTro={(ten) => thongBao(`Chưa thêm được ${ten}`, `Zalo chưa mở API cho ${ten} trong bài viết. Bạn lưu nháp ở đây rồi thêm ${ten} trên web Zalo OA nhé.`)} />
            {trong.length > 0 && <p role="status" className="mt-2 rounded-lg bg-brand-faint px-3 py-2 text-xs text-brand-text">Còn {trong.length} chỗ chưa điền: {trong.join(' ')}. Điền ở cột Điền nhanh.</p>}
          </O>
          <O ten="Nút thao tác" ghiChu="Trang này chưa gửi được nút thật, nên nút hiện thành dòng link ở cuối bài.">
            <div className="grid gap-3 sm:grid-cols-2">
              <ODem value={chuNut} onChange={setChuNut} toiDa={NUT_TOI_DA} dem={T(chuNut).length} placeholder="Nhập nội dung nút" />
              <input value={linkNut} onChange={(e) => setLinkNut(e.target.value)} placeholder="Đường dẫn: https://..." inputMode="url" aria-label="Đường dẫn của nút" className={inputClass} />
            </div>
          </O>
        </div>

        <aside aria-label="Xem trước bài viết" className="hidden min-w-0 lg:sticky lg:top-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:max-h-[calc(100dvh-11rem)] lg:flex-col">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">Xem trước</h3>
            <span className="text-xs text-muted">Cập nhật ngay khi bạn gõ</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto rounded-[28px] border-[6px] border-line bg-surface p-4 shadow-sm">
            <NoiDungXemTruoc bia={bia} tieuDe={tieuDe} tacGia={tacGia} moTa={moTa} bien={bien} noiDung={TH(noiDung)} chuNut={chuNut} linkNut={linkNut} />
          </div>
          <p className="mt-2 text-xs text-muted">Gần giống cách bài hiện trên Zalo, không giống hoàn toàn.</p>
        </aside>

        <details className="group min-w-0 rounded-xl border border-line bg-surface lg:col-start-1">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold">
            {suaId ? 'Điền nhanh và đoạn hay dùng' : 'Mẫu có sẵn, Điền nhanh và đoạn hay dùng'}
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180"><path d="m6 9 6 6 6-6" /></svg>
          </summary>
        <div className="grid gap-4 border-t border-line p-4 md:grid-cols-3">
          {!suaId && <section aria-labelledby="mau-co-san" className="min-w-0">
            <h3 id="mau-co-san" className="text-sm font-semibold">Mẫu có sẵn</h3>
            <p className="mb-2 text-xs text-muted">Không bắt buộc. Chọn mẫu sẽ điền tiêu đề, mô tả và nội dung.</p>
            <ul className="flex flex-col gap-1.5">
              {MAU_BAI.map((m) => (
                <li key={m.id}>
                  <button type="button" aria-pressed={mauDung === m.id} onClick={() => chonMau(m)} className={`flex min-h-11 w-full flex-col rounded-lg border px-3 py-1.5 text-left ${mauDung === m.id ? 'border-brand-button bg-brand-faint' : 'border-line hover:bg-fill'}`}>
                    <span className="text-sm font-semibold">{m.ten}</span>
                    <span className="line-clamp-1 text-xs text-muted">{m.mo}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>}
          <section aria-labelledby="dien-nhanh" className="min-w-0">
            <h3 id="dien-nhanh" className="text-sm font-semibold">Điền nhanh</h3>
            <p className="mb-3 text-xs text-muted">Chỗ dạng {'{tên}'} trong bài tự thay bằng thông tin ở đây.</p>
            <div className="flex flex-col gap-2.5">
              {BIEN_MAU.map((b) => (
                <label key={b.k} className="flex flex-col gap-1">
                  <span className="text-xs font-medium">{b.ten} <span className="font-normal text-muted">{`{${b.k}}`}</span></span>
                  {b.dai ? (
                    <textarea value={bien[b.k] ?? ''} onChange={(e) => setBien((v) => ({ ...v, [b.k]: e.target.value }))} placeholder={b.vd} rows={3} className={`${inputClass} py-2`} />
                  ) : (
                    <input value={bien[b.k] ?? ''} onChange={(e) => setBien((v) => ({ ...v, [b.k]: e.target.value }))} placeholder={b.vd} className={inputClass} />
                  )}
                </label>
              ))}
            </div>
          </section>
          <section aria-labelledby="doan-hay-dung" className="min-w-0">
            <h3 id="doan-hay-dung" className="mb-2 text-sm font-semibold">Đoạn hay dùng <span className="font-normal text-muted">(thêm vào cuối bài)</span></h3>
            <div className="flex flex-wrap gap-2">
              {DOAN_HAY_DUNG.map((d) => (
                <button key={d.ten} type="button" onClick={() => themDoan(d.value)} className="btn btn-ghost btn-sm">{d.ten}</button>
              ))}
            </div>
          </section>
        </div>
        </details>
      </div>

      {xemTruoc && (
        <XemTruoc onClose={() => setXemTruoc(false)} bia={bia} tieuDe={tieuDe} tacGia={tacGia} moTa={moTa} bien={bien} noiDung={TH(khung.current?.innerHTML ?? noiDung)} chuNut={chuNut} linkNut={linkNut} />
      )}
      {mauCho && (
        <Modal
          title={`Dùng mẫu "${mauCho.ten}"?`}
          onClose={() => setMauCho(null)}
          width={440}
          footer={
            <div className="flex w-full justify-end gap-2">
              <button type="button" onClick={() => setMauCho(null)} className="btn btn-ghost">Giữ bài hiện tại</button>
              <button type="button" onClick={() => { apMau(mauCho); setMauCho(null); }} className="btn btn-primary">Dùng mẫu</button>
            </div>
          }
        >
          <p className="text-sm">Tiêu đề, mô tả và nội dung đang soạn sẽ được thay bằng mẫu này. Ảnh đại diện, tác giả, nút thao tác và thông tin Điền nhanh được giữ nguyên.</p>
        </Modal>
      )}
      {hopTB}
    </Modal>
  );
}

/** Một ô trong khung soạn: nhãn (có dấu * nếu bắt buộc) và nội dung. */
function O({ ten, batBuoc, ghiChu, children }: { ten: string; batBuoc?: boolean; ghiChu?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{ten}{batBuoc && <span aria-hidden="true" className="ml-1 text-brand-text">*</span>}</span>
      {ghiChu && <span className="-mt-1 text-xs text-muted">{ghiChu}</span>}
      {children}
    </div>
  );
}

/** Ô chữ có bộ đếm ký tự nằm trong ô, bên phải (giống Zalo). Vượt giới hạn thì số đếm đổi màu, không tự cắt. */
function ODem({ value, onChange, toiDa, dem, placeholder }: { value: string; onChange: (v: string) => void; toiDa: number; dem: number; placeholder: string }) {
  const qua = dem > toiDa;
  return (
    <div className="relative">
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} aria-invalid={qua} className={`${inputClass} pr-16`} />
      <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums ${qua ? 'font-semibold text-brand-text' : 'text-muted'}`}>{dem}/{toiDa}</span>
    </div>
  );
}

/** Ô tải ảnh đại diện: kéo thả hoặc bấm để chọn. Có ảnh thì hiện ảnh kèm Đổi ảnh / Xoá ảnh. */
function AnhDaiDien({ url, dangTai, onChon, onXoa }: { url: string; dangTai: boolean; onChon: (f: File | undefined) => void; onXoa: () => void }) {
  const chon = useRef<HTMLInputElement>(null);
  const [keo, setKeo] = useState(false);
  const moChon = () => chon.current?.click();
  return (
    <div>
      <input ref={chon} type="file" accept="image/*" hidden onChange={(e) => { onChon(e.target.files?.[0]); e.target.value = ''; }} />
      {url ? (
        <div className="flex flex-col gap-2">
          <img src={url} alt="Ảnh đại diện bài viết" className="aspect-[16/9] w-full rounded-xl border border-line object-cover" />
          <div className="flex gap-2">
            <button type="button" onClick={moChon} disabled={dangTai} className="btn btn-ghost btn-sm">{dangTai ? 'Đang tải ảnh...' : 'Đổi ảnh'}</button>
            <button type="button" onClick={onXoa} disabled={dangTai} className="btn btn-ghost btn-sm">Xoá ảnh</button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={moChon}
          disabled={dangTai}
          onDragOver={(e) => { e.preventDefault(); setKeo(true); }}
          onDragLeave={() => setKeo(false)}
          onDrop={(e) => { e.preventDefault(); setKeo(false); onChon(e.dataTransfer.files?.[0]); }}
          className={`flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-sm ${keo ? 'border-brand-button bg-brand-faint' : 'border-field bg-fill hover:bg-brand-faint'}`}
        >
          <svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-brand-text"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></svg>
          <span className="text-muted">{dangTai ? 'Đang tải ảnh...' : <>Kéo ảnh vào đây hoặc <strong className="text-brand-text">bấm để tải ảnh</strong></>}</span>
          <span className="text-xs text-muted">Ảnh ngang, tối đa {ANH_TOI_DA_MB} MB (tự nén dưới 1 MB cho Zalo)</span>
        </button>
      )}
    </div>
  );
}

const Icon = ({ d, children }: { d?: string; children?: ReactNode }) => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{d ? <path d={d} /> : children}</svg>
);

/**
 * Khung nội dung có định dạng (contentEditable). Thanh công cụ dùng `execCommand`; dán vào chỉ lấy chữ thuần để không
 * kéo theo định dạng lạ. Ảnh tải lên máy chủ rồi chèn tại chỗ con trỏ. HTML được làm sạch lại khi gửi (`tachKhoi`).
 */
function KhungNoiDung({ khung, onDoi, onLoi, onChuaHoTro }: { khung: RefObject<HTMLDivElement | null>; onDoi: (html: string) => void; onLoi: (l: string) => void; onChuaHoTro: (ten: string) => void }) {
  const chonAnh = useRef<HTMLInputElement>(null);
  const viTri = useRef<Range | null>(null);
  const [moEmoji, setMoEmoji] = useState(false);
  const [dangTai, setDangTai] = useState(false);
  const [, setLan] = useState(0);

  useEffect(() => {
    const capNhat = () => setLan((n) => n + 1);
    document.addEventListener('selectionchange', capNhat);
    return () => document.removeEventListener('selectionchange', capNhat);
  }, []);

  const baoDoi = () => onDoi(khung.current?.innerHTML ?? '');
  const giuViTri = () => {
    const s = window.getSelection();
    if (s && s.rangeCount && khung.current?.contains(s.anchorNode)) viTri.current = s.getRangeAt(0).cloneRange();
  };
  const veViTri = () => {
    khung.current?.focus();
    const s = window.getSelection();
    if (viTri.current && s) {
      s.removeAllRanges();
      s.addRange(viTri.current);
    }
  };
  const lenh = (cmd: string, gt?: string) => {
    veViTri();
    document.execCommand(cmd, false, gt);
    baoDoi();
  };
  const dangBat = (cmd: string) => {
    try {
      return khung.current?.contains(window.getSelection()?.anchorNode ?? null) ? document.queryCommandState(cmd) : false;
    } catch {
      return false;
    }
  };
  const trongTrichDan = () => {
    let n: Node | null = window.getSelection()?.anchorNode ?? null;
    while (n && n !== khung.current) {
      if (n instanceof HTMLElement && n.tagName === 'BLOCKQUOTE') return true;
      n = n.parentNode;
    }
    return false;
  };
  const chenAnh = async (file: File | undefined) => {
    if (!file) return;
    setDangTai(true);
    onLoi('');
    try {
      const url = await taiAnh(file);
      lenh('insertHTML', `<p><img src="${maHoa(url)}" alt=""></p><p><br></p>`);
    } catch (e) {
      onLoi(loiCua(e));
    } finally {
      setDangTai(false);
    }
  };

  const nut = (nhan: string, bat: boolean, onClick: () => void, icon: ReactNode, phu = '') => (
    <button
      type="button"
      title={nhan}
      aria-label={nhan}
      aria-pressed={bat}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`grid size-9 place-items-center rounded-md ${bat ? 'bg-brand-faint text-brand-text' : 'text-ink hover:bg-fill'} ${phu}`}
    >
      {icon}
    </button>
  );

  return (
    <div className="overflow-hidden rounded-lg border border-field focus-within:border-brand-button">
      <div role="toolbar" aria-label="Định dạng nội dung" className="flex flex-wrap items-center gap-0.5 border-b border-line bg-fill px-1.5 py-1">
        {nut('In đậm', dangBat('bold'), () => lenh('bold'), <Icon d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" />)}
        {nut('In nghiêng', dangBat('italic'), () => lenh('italic'), <Icon d="M14 5h-4M14 19h-4M14 5l-4 14" />)}
        {nut('Gạch chân', dangBat('underline'), () => lenh('underline'), <Icon d="M7 4v7a5 5 0 0 0 10 0V4M6 20h12" />)}
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
        {nut(dangTai ? 'Đang tải ảnh' : 'Chèn ảnh', false, () => { giuViTri(); chonAnh.current?.click(); }, <Icon><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></Icon>)}
        <div className="relative">
          {nut('Biểu tượng cảm xúc', moEmoji, () => { giuViTri(); setMoEmoji((v) => !v); }, <Icon><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01" /></Icon>)}
          {moEmoji && (
            <div role="dialog" aria-label="Chọn biểu tượng cảm xúc" className="absolute left-0 top-10 z-20 grid w-64 grid-cols-8 gap-0.5 rounded-lg border border-line bg-surface p-2 shadow-lg">
              {EMOJI.map((e) => (
                <button key={e} type="button" aria-label={`Chèn ${e}`} onMouseDown={(ev) => ev.preventDefault()} onClick={() => { lenh('insertText', e); setMoEmoji(false); }} className="grid size-7 place-items-center rounded text-lg hover:bg-fill">{e}</button>
              ))}
            </div>
          )}
        </div>
        {nut('Trích dẫn', trongTrichDan(), () => lenh('formatBlock', trongTrichDan() ? 'p' : 'blockquote'), <Icon d="M7 7h4v4c0 3-2 5-4 6M15 7h4v4c0 3-2 5-4 6" />)}
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
        {nut('Video (chưa có API)', false, () => onChuaHoTro('video'), <Icon><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m10 9 5 3-5 3z" /></Icon>, 'opacity-50')}
        {nut('Thẻ sản phẩm (chưa có API)', false, () => onChuaHoTro('thẻ sản phẩm'), <Icon d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0" />, 'opacity-50')}
        {nut('Biểu mẫu (chưa có API)', false, () => onChuaHoTro('biểu mẫu'), <Icon><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></Icon>, 'opacity-50')}
        {nut('Hộp quà (chưa có API)', false, () => onChuaHoTro('hộp quà'), <Icon d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0" />, 'opacity-50')}
      </div>
      <input ref={chonAnh} type="file" accept="image/*" hidden onChange={(e) => { void chenAnh(e.target.files?.[0]); e.target.value = ''; }} />
      <div
        ref={khung}
        role="textbox"
        aria-multiline="true"
        aria-label="Nội dung bài viết"
        contentEditable
        suppressContentEditableWarning
        data-trong="Nhập nội dung"
        onFocus={() => document.execCommand('defaultParagraphSeparator', false, 'p')}
        onInput={baoDoi}
        onBlur={giuViTri}
        onKeyUp={giuViTri}
        onMouseUp={giuViTri}
        onPaste={(e) => {
          // Chỉ dán chữ thuần: định dạng từ Word/web có thể mang thẻ và kiểu lạ.
          e.preventDefault();
          document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
          baoDoi();
        }}
        className="bai-soan min-h-80 px-4 py-3 text-[0.9375rem] leading-relaxed outline-none"
      />
    </div>
  );
}

type XemTruocProps = { bia: string; tieuDe: string; tacGia: string; moTa: string; bien: Record<string, string>; noiDung: string; chuNut: string; linkNut: string };

/** Xem trước trên màn hình hẹp (dưới 1024px): mở thành hộp vì không đủ chỗ cho cột bên phải. */
function XemTruoc({ onClose, ...p }: XemTruocProps & { onClose: () => void }) {
  return (
    <Modal title="Xem trước bài viết" subtitle="Gần giống cách bài hiện trên Zalo, không giống hoàn toàn." onClose={onClose} width={440}>
      <NoiDungXemTruoc {...p} />
    </Modal>
  );
}

/** Thân bài xem trước như trên điện thoại. Chỗ chưa điền được tô nổi. */
function NoiDungXemTruoc({ bia, tieuDe, tacGia, moTa, bien, noiDung, chuNut, linkNut }: XemTruocProps) {
  const tam = document.createElement('div');
  tam.innerHTML = noiDung;
  const khoi = tachKhoi(tam);
  // HTML đã làm sạch (chỉ thẻ định dạng, không thuộc tính) nên hiện bằng innerHTML an toàn; chỗ chưa điền bọc <mark>.
  const toNoi = (html: string) => lamSachHtml(html).replace(/\{(\w+)\}/g, '<mark class="rounded bg-brand-faint px-1 font-semibold text-brand-text">{$1}</mark>');
  const chu = (x: string) => toNoi(maHoa(thayBien(x, bien)));
  const moTaThe = moTa.trim() ? thayBien(moTa, bien).trim() : moTaTuDong(tam) || thayBien(tieuDe, bien).trim();
  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Thẻ gửi khách" className="flex flex-col gap-2">
        <h4 className="text-xs font-semibold text-muted">Thẻ gửi khách</h4>
        <div className="overflow-hidden rounded-xl border border-line bg-fill">
          {laHttps(bia) ? <img src={bia} alt="" className="aspect-[16/9] w-full object-cover" /> : <div className="grid aspect-[16/9] place-items-center text-sm text-muted">Chưa có ảnh đại diện</div>}
          <div className="flex flex-col gap-1 p-3">
            <p className="break-words font-semibold leading-snug" dangerouslySetInnerHTML={{ __html: tieuDe.trim() ? chu(tieuDe) : '(Chưa có tiêu đề)' }} />
            {moTaThe ? <p className="line-clamp-5 break-words text-sm">{moTaThe}</p> : <p className="text-sm text-muted">Chưa có mô tả.</p>}
          </div>
        </div>
      </section>
      <h4 className="-mb-3 text-xs font-semibold text-muted">Bài chi tiết</h4>
      <article className="flex flex-col gap-3 text-[0.9375rem] leading-relaxed">
        {laHttps(bia) ? <img src={bia} alt="" className="aspect-[16/9] w-full rounded-lg object-cover" /> : <div className="grid aspect-[16/9] place-items-center rounded-lg bg-fill text-sm text-muted">Chưa có ảnh đại diện</div>}
        <h3 className="break-words text-lg font-semibold leading-snug" dangerouslySetInnerHTML={{ __html: tieuDe.trim() ? chu(tieuDe) : '(Chưa có tiêu đề)' }} />
        {tacGia.trim() && <p className="text-xs text-muted" dangerouslySetInnerHTML={{ __html: chu(tacGia) }} />}
        {khoi.map((k, i) =>
          k.type === 'image' ? <img key={i} src={k.url} alt="" loading="lazy" className="w-full rounded-lg" /> : <div key={i} className="bai-soan break-words" dangerouslySetInnerHTML={{ __html: toNoi(k.content) }} />,
        )}
        {khoi.length === 0 && <p className="text-sm text-muted">Chưa có nội dung.</p>}
        {chuNut.trim() && linkNut.trim() && <p className="break-words"><b dangerouslySetInnerHTML={{ __html: chu(chuNut) }} />: <span className="text-brand-text">{linkNut}</span></p>}
      </article>
    </div>
  );
}

/** Sau khi gửi: chờ Zalo tạo xong; nếu bấm Xuất bản thì tự cho hiện bài. */
function KetQuaTao({ kq, setKq, duocXuatBan, onClose, onDaTao }: { kq: KetQua; setKq: Dispatch<SetStateAction<KetQua | null>>; duocXuatBan: boolean; onClose: () => void; onDaTao: () => void }) {
  const [hien, setHien] = useState<'chua' | 'dang' | 'xong'>('chua');
  const [loiHien, setLoiHien] = useState('');
  const hienChoKhach = async (id: string) => {
    setHien('dang');
    setLoiHien('');
    try {
      await post(`/broadcasts/articles/${encodeURIComponent(id)}/status`, { status: 'show' });
      setHien('xong');
      onDaTao();
    } catch (e) {
      setHien('chua');
      setLoiHien(loiCua(e));
    }
  };

  // Zalo tạo bài không đồng bộ: hỏi tiến độ mỗi 2 giây, tối đa 10 lần.
  useEffect(() => {
    if (kq.trangThai !== 'dang-xu-ly' || !kq.token) return;
    let lan = 0;
    let huy = false;
    const h = setInterval(async () => {
      lan += 1;
      try {
        const r = await fetcher<{ xong: boolean; id: string | null }>(`/broadcasts/articles/progress?token=${encodeURIComponent(kq.token!)}`);
        if (huy) return;
        if (r.xong) {
          clearInterval(h);
          setKq((x) => (x ? { ...x, trangThai: 'xong', id: r.id } : x));
          onDaTao();
          if (kq.xuatBan && duocXuatBan && r.id) void hienChoKhach(r.id);
          return;
        }
      } catch {
        /* thử lại lần sau */
      }
      if (lan >= 10 && !huy) {
        clearInterval(h);
        setKq((x) => (x ? { ...x, trangThai: 'qua-lau' } : x));
      }
    }, 2000);
    return () => {
      huy = true;
      clearInterval(h);
    };
  }, [kq.token, kq.trangThai]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal title="Soạn bài viết Zalo" onClose={onClose} width={560} footer={<div className="flex w-full justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-primary">Đóng</button></div>}>
      <div role="status" className="flex flex-col gap-3 text-sm">
        {kq.trangThai === 'dang-xu-ly' && <p>Đã gửi bài lên Zalo, đang chờ Zalo xử lý...</p>}
        {kq.trangThai === 'xong' && (
          <>
            {hien === 'xong' ? (
              <p className="font-semibold text-green-ink">Bài đã được xuất bản, khách thấy được.</p>
            ) : hien === 'dang' ? (
              <p>Zalo đã tạo bài, đang xuất bản...</p>
            ) : (
              <>
                <p className="font-semibold">Zalo đã tạo bài. Bài đang là <strong>nháp (ẩn)</strong>, khách chưa thấy.</p>
                <p className="text-muted">Bài hiện ở tab Bài viết Zalo (nhãn "Đã ẩn"). Kiểm tra lại rồi mới xuất bản.</p>
                {duocXuatBan && kq.id && <button type="button" onClick={() => void hienChoKhach(kq.id!)} className="btn btn-primary self-start">Xuất bản bài này</button>}
                {!duocXuatBan && <p className="text-muted">Chỉ admin xuất bản được. Nhờ admin kiểm tra và xuất bản nhé.</p>}
              </>
            )}
            <ErrorText>{loiHien}</ErrorText>
          </>
        )}
        {kq.trangThai === 'qua-lau' && <p>Zalo đã nhận bài nhưng chưa báo xong. Bạn bấm "Làm mới" ở tab Bài viết Zalo sau ít phút để xem. Nếu không thấy bài thì kiểm tra trên Zalo OA.</p>}
      </div>
    </Modal>
  );
}

