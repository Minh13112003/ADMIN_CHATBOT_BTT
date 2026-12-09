import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { Field, Modal, UnderlineTabs, inputClass, ErrorText } from '@/components/ui';
import { fetcher, loiCua, post } from '@/lib/api';
import { BIEN_MAU, DOAN_HAY_DUNG, MAU_BAI, choConTrong, tachCho, thayBien, type Mau } from '@/lib/mau-bai-viet';
import type { Me } from '@/lib/types';

const TIEU_DE_TOI_DA = 150;
const TAC_GIA_TOI_DA = 50;
const MO_TA_TOI_DA = 300;
const SO_KHOI_TOI_DA = 30;
const KHOI_CHU_TOI_DA = 5000;
const BUOC = ['Hình ảnh', 'Tiêu đề', 'Nội dung'];

type Khoi = { id: number; type: 'text' | 'image'; value: string };
type KetQua = { token: string | null; trangThai: 'dang-xu-ly' | 'xong' | 'qua-lau'; id: string | null };

const laHttps = (v: string) => {
  try {
    return new URL(v.trim()).protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Soạn bài viết Zalo (2026-12-09). Bài luôn tạo ở trạng thái ẨN (khách chưa thấy). Người có quyền (admin, admin phòng)
 * mở bài trong danh sách, xem lại rồi bấm hiện. Chỉ có khối chữ và ảnh (ảnh nhập bằng link https); thẻ tương tác
 * (bộ sưu tập, biểu mẫu, hộp quà) Zalo chưa mở cho API nên vẫn thêm trên web OA. Chưa chạy với OA thật.
 */
export default function SoanBaiViet({ onClose, onDaTao }: { onClose: () => void; onDaTao: () => void }) {
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  const dem = useRef(1);
  const [tieuDe, setTieuDe] = useState('');
  const [tacGia, setTacGia] = useState('');
  const [moTa, setMoTa] = useState('');
  const [bia, setBia] = useState('');
  const [khoi, setKhoi] = useState<Khoi[]>([{ id: 0, type: 'text', value: '' }]);
  const [bien, setBien] = useState<Record<string, string>>({});
  const [mauDung, setMauDung] = useState<string | null>(null);
  const [mauCho, setMauCho] = useState<Mau | null>(null);
  const [loi, setLoi] = useState('');
  const [buoc, setBuoc] = useState(0);
  const [dangGui, setDangGui] = useState(false);
  const [kq, setKq] = useState<KetQua | null>(null);
  const [daLayTen, setDaLayTen] = useState(false);

  useEffect(() => {
    if (me && !daLayTen && !tacGia) {
      setTacGia(me.fullName.slice(0, TAC_GIA_TOI_DA));
      setDaLayTen(true);
    }
  }, [me, daLayTen, tacGia]);

  const them = (type: 'text' | 'image') => {
    if (khoi.length >= SO_KHOI_TOI_DA) return setLoi(`Mỗi bài tối đa ${SO_KHOI_TOI_DA} khối nội dung`);
    setLoi('');
    setKhoi((k) => [...k, { id: dem.current++, type, value: '' }]);
  };
  const sua = (id: number, value: string) => setKhoi((k) => k.map((x) => (x.id === id ? { ...x, value } : x)));
  const xoa = (id: number) => setKhoi((k) => k.filter((x) => x.id !== id));
  const doiCho = (i: number, huong: -1 | 1) =>
    setKhoi((k) => {
      const j = i + huong;
      if (j < 0 || j >= k.length) return k;
      const m = [...k];
      [m[i], m[j]] = [m[j]!, m[i]!];
      return m;
    });

  const T = (x: string) => thayBien(x, bien);
  const trong = [...new Set([tieuDe, tacGia, moTa, ...khoi.filter((k) => k.type === 'text').map((k) => k.value)].flatMap((x) => choConTrong(x, bien)))];
  const quaGioiHan = T(tieuDe).length > TIEU_DE_TOI_DA || T(tacGia).length > TAC_GIA_TOI_DA || T(moTa).length > MO_TA_TOI_DA || khoi.some((k) => k.type === 'text' && T(k.value).length > KHOI_CHU_TOI_DA);

  const apMau = (m: Mau) => {
    setMauDung(m.id);
    setTieuDe(m.tieuDe);
    setMoTa(m.moTa);
    setKhoi(m.khoi.map((k) => ({ id: dem.current++, type: k.type, value: k.value })));
    setLoi('');
  };
  const chonMau = (m: Mau) => {
    // Đang có nội dung thì hỏi trước khi thay, tránh mất bài đang soạn.
    if (tieuDe.trim() || moTa.trim() || khoi.some((k) => k.value.trim())) setMauCho(m);
    else apMau(m);
  };
  const themDoan = (value: string) => {
    if (khoi.length >= SO_KHOI_TOI_DA) return setLoi(`Mỗi bài tối đa ${SO_KHOI_TOI_DA} khối nội dung`);
    setLoi('');
    setKhoi((k) => [...k, { id: dem.current++, type: 'text', value }]);
  };

  /** Trả về bước có lỗi (để nhảy về đó) và câu báo lỗi. */
  const kiemTra = (): { buoc: number; loi: string } | null => {
    if (!laHttps(bia)) return { buoc: 0, loi: 'Ảnh bìa phải là đường dẫn bắt đầu bằng https://' };
    if (!T(tieuDe).trim()) return { buoc: 1, loi: 'Nhập tiêu đề bài viết' };
    if (!T(tacGia).trim()) return { buoc: 1, loi: 'Nhập tên tác giả' };
    if (quaGioiHan) return { buoc: 1, loi: 'Có ô vượt giới hạn ký tự, rút ngắn lại nhé' };
    const co = khoi.filter((k) => k.value.trim());
    if (co.length === 0) return { buoc: 2, loi: 'Thêm ít nhất một đoạn chữ hoặc một ảnh vào nội dung' };
    if (co.some((k) => k.type === 'image' && !laHttps(k.value))) return { buoc: 2, loi: 'Ảnh trong bài phải là đường dẫn bắt đầu bằng https://' };
    if (trong.length) return { buoc: 2, loi: `Còn chỗ chưa điền: ${trong.join(' ')}. Điền ở ô Điền nhanh hoặc xoá chỗ đó khỏi bài.` };
    return null;
  };

  const gui = async () => {
    const l = kiemTra();
    if (l) {
      setBuoc(l.buoc);
      return setLoi(l.loi);
    }
    setLoi('');
    setDangGui(true);
    try {
      const r = await post<{ token: string | null }>('/broadcasts/articles', {
        title: T(tieuDe).trim(),
        author: T(tacGia).trim(),
        description: T(moTa).trim(),
        coverUrl: bia.trim(),
        blocks: khoi.filter((k) => k.value.trim()).map((k) => (k.type === 'text' ? { type: 'text', content: T(k.value).trim() } : { type: 'image', url: k.value.trim() })),
      });
      onDaTao();
      setKq({ token: r.token, trangThai: r.token ? 'dang-xu-ly' : 'qua-lau', id: null });
    } catch (e) {
      setLoi(loiCua(e));
    } finally {
      setDangGui(false);
    }
  };

  // Zalo tạo bài không đồng bộ: hỏi tiến độ mỗi 2 giây, tối đa 10 lần.
  useEffect(() => {
    if (!kq || kq.trangThai !== 'dang-xu-ly' || !kq.token) return;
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
  }, [kq?.token, kq?.trangThai]); // eslint-disable-line react-hooks/exhaustive-deps

  const [hien, setHien] = useState<'chua' | 'dang' | 'xong'>('chua');
  const [loiHien, setLoiHien] = useState('');
  const duocHien = me?.role === 'ADMIN' || me?.role === 'DEPT_ADMIN';
  const hienChoKhach = async () => {
    if (!kq?.id) return;
    setHien('dang');
    setLoiHien('');
    try {
      await post(`/broadcasts/articles/${encodeURIComponent(kq.id)}/status`, { status: 'show' });
      setHien('xong');
      onDaTao();
    } catch (e) {
      setHien('chua');
      setLoiHien(loiCua(e));
    }
  };

  if (kq) {
    return (
      <Modal
        title="Soạn bài viết Zalo"
        onClose={onClose}
        width={560}
        footer={<div className="flex w-full justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-primary">Đóng</button></div>}
      >
        <div role="status" className="flex flex-col gap-3 text-sm">
          {kq.trangThai === 'dang-xu-ly' && <p>Đã gửi bài lên Zalo, đang chờ Zalo xử lý...</p>}
          {kq.trangThai === 'xong' && (
            <>
              <p className="font-semibold">Zalo đã tạo bài. Bài đang <strong>ẩn</strong>, khách chưa thấy.</p>
              <p className="text-muted">Bài hiện ở tab Bài viết Zalo (có nhãn "Đã ẩn"). Kiểm tra lại nội dung trên Zalo OA rồi mới cho hiện.</p>
              {duocHien && kq.id && hien !== 'xong' && (
                <div className="flex flex-col gap-2">
                  <button type="button" onClick={() => void hienChoKhach()} disabled={hien === 'dang'} className="btn btn-primary self-start">{hien === 'dang' ? 'Đang xử lý...' : 'Cho hiện bài này'}</button>
                  <ErrorText>{loiHien}</ErrorText>
                </div>
              )}
              {hien === 'xong' && <p className="font-semibold text-green-ink">Bài đã được cho hiện.</p>}
              {!duocHien && <p className="text-muted">Chỉ admin mới cho hiện bài. Nhờ admin kiểm tra và bấm hiện nhé.</p>}
            </>
          )}
          {kq.trangThai === 'qua-lau' && (
            <p>Zalo đã nhận bài nhưng chưa báo xong. Bạn bấm "Làm mới" ở tab Bài viết Zalo sau ít phút để xem. Nếu không thấy bài thì kiểm tra trên Zalo OA.</p>
          )}
        </div>
      </Modal>
    );
  }

  const buocCuoi = BUOC.length - 1;
  const tiep = () => {
    setLoi('');
    setBuoc((b) => Math.min(buocCuoi, b + 1));
  };

  return (
    <Modal
      full
      title="Soạn bài viết Zalo"
      subtitle="Bài tạo xong sẽ ở trạng thái ẩn, khách chưa thấy. Kiểm tra lại rồi mới cho hiện."
      onClose={onClose}
      top={<UnderlineTabs label="Các bước soạn bài" items={BUOC.map((ten, i) => ({ key: String(i), label: `${i + 1}. ${ten}` }))} value={String(buoc)} onChange={(v) => { setLoi(''); setBuoc(Number(v)); }} />}
      footer={
        <div className="flex w-full flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1"><ErrorText>{loi}</ErrorText></div>
          <button type="button" onClick={onClose} className="btn btn-ghost">Huỷ</button>
          {buoc > 0 && <button type="button" onClick={() => { setLoi(''); setBuoc(buoc - 1); }} className="btn btn-ghost">Quay lại</button>}
          {buoc < buocCuoi ? (
            <button type="button" onClick={tiep} className="btn btn-primary">Tiếp tục</button>
          ) : (
            <button type="button" onClick={() => void gui()} disabled={dangGui} className="btn btn-primary">{dangGui ? 'Đang gửi lên Zalo...' : 'Tạo bài (ẩn)'}</button>
          )}
        </div>
      }
    >
      {buoc === 0 && (
        <section aria-labelledby="b-anh" className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          <div>
            <h3 id="b-anh" className="text-base font-semibold">Ảnh bìa</h3>
            <p className="text-sm text-muted">Ảnh hiện đầu bài và trên thẻ bài. Dán đường dẫn ảnh công khai bắt đầu bằng https://. Ảnh nằm trong bài thêm ở bước Nội dung.</p>
          </div>
          <Field label="Link ảnh bìa">
            <input value={bia} onChange={(e) => setBia(e.target.value)} placeholder="https://..." inputMode="url" className={inputClass} />
          </Field>
          <div className="flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-field bg-fill">
            {laHttps(bia) ? (
              <img src={bia.trim()} alt="Ảnh bìa xem trước" referrerPolicy="no-referrer" className="size-full object-cover" />
            ) : (
              <span className="px-4 text-center text-sm text-muted">{bia.trim() ? 'Link chưa hợp lệ, cần bắt đầu bằng https://' : 'Ảnh bìa sẽ hiện ở đây'}</span>
            )}
          </div>
        </section>
      )}

      {buoc === 1 && (
        <section aria-labelledby="b-tieude" className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          <div>
            <h3 id="b-tieude" className="text-base font-semibold">Tiêu đề bài</h3>
            <p className="text-sm text-muted">Có thể gõ chỗ trống dạng {'{tên tour}'} nếu dùng mẫu, điền thông tin ở bước Nội dung.</p>
          </div>
          <Field label={`Tiêu đề (${T(tieuDe).length}/${TIEU_DE_TOI_DA})`}>
            <input value={tieuDe} onChange={(e) => setTieuDe(e.target.value)} className={inputClass} />
          </Field>
          <Field label={`Tác giả (${T(tacGia).length}/${TAC_GIA_TOI_DA})`}>
            <input value={tacGia} onChange={(e) => setTacGia(e.target.value)} className={inputClass} />
          </Field>
          <Field label={`Mô tả ngắn (${T(moTa).length}/${MO_TA_TOI_DA})`}>
            <textarea value={moTa} onChange={(e) => setMoTa(e.target.value)} rows={4} className={`${inputClass} py-2`} />
          </Field>
        </section>
      )}

      {buoc === 2 && (
        <div className="mx-auto grid w-full max-w-7xl gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="flex min-w-0 flex-col gap-5">
            <section aria-labelledby="chon-mau">
              <h3 id="chon-mau" className="mb-2 text-sm font-semibold">Mẫu có sẵn <span className="font-normal text-muted">(không bắt buộc, dùng mẫu sẽ điền luôn tiêu đề và mô tả ở bước 2)</span></h3>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {MAU_BAI.map((m) => (
                  <li key={m.id}>
                    <button type="button" aria-pressed={mauDung === m.id} onClick={() => chonMau(m)} className={`flex min-h-11 w-full flex-col gap-0.5 rounded-lg border px-3 py-2 text-left ${mauDung === m.id ? 'border-brand-button bg-brand-faint' : 'border-line bg-surface hover:bg-fill'}`}>
                      <span className="text-sm font-semibold">{m.ten}</span>
                      <span className="line-clamp-1 text-xs text-muted">{m.mo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <details open className="rounded-lg border border-line">
              <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold">
                Điền nhanh <span className="font-normal text-muted">(chỗ {'{tên}'} trong bài tự thay bằng thông tin này)</span>
              </summary>
              <div className="grid gap-3 border-t border-line p-3 sm:grid-cols-2 xl:grid-cols-3">
                {BIEN_MAU.map((b) => (
                  <div key={b.k} className={b.dai ? 'sm:col-span-2 xl:col-span-3' : ''}>
                    <Field label={b.ten}>
                      {b.dai ? (
                        <textarea value={bien[b.k] ?? ''} onChange={(e) => setBien((v) => ({ ...v, [b.k]: e.target.value }))} placeholder={b.vd} rows={2} className={`${inputClass} py-2`} />
                      ) : (
                        <input value={bien[b.k] ?? ''} onChange={(e) => setBien((v) => ({ ...v, [b.k]: e.target.value }))} placeholder={b.vd} className={inputClass} />
                      )}
                    </Field>
                  </div>
                ))}
              </div>
            </details>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold">Nội dung bài ({khoi.length}/{SO_KHOI_TOI_DA} khối)</legend>
              {khoi.map((k, i) => (
                <div key={k.id} className="flex flex-col gap-1.5 rounded-lg border border-line p-3">
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <span className="font-semibold">{k.type === 'text' ? 'Đoạn chữ' : 'Ảnh (link https://)'}</span>
                    <span className="ml-auto flex gap-1">
                      <button type="button" onClick={() => doiCho(i, -1)} disabled={i === 0} aria-label="Đưa khối lên" className="btn btn-ghost btn-sm">Lên</button>
                      <button type="button" onClick={() => doiCho(i, 1)} disabled={i === khoi.length - 1} aria-label="Đưa khối xuống" className="btn btn-ghost btn-sm">Xuống</button>
                      <button type="button" onClick={() => xoa(k.id)} aria-label="Xoá khối" className="btn btn-ghost btn-sm">Xoá</button>
                    </span>
                  </div>
                  {k.type === 'text' ? (
                    <textarea value={k.value} onChange={(e) => sua(k.id, e.target.value)} rows={4} aria-label="Nội dung đoạn chữ" className={`${inputClass} py-2`} />
                  ) : (
                    <input value={k.value} onChange={(e) => sua(k.id, e.target.value)} placeholder="https://..." inputMode="url" aria-label="Link ảnh" className={inputClass} />
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => them('text')} className="btn btn-ghost btn-sm">Thêm đoạn chữ</button>
                <button type="button" onClick={() => them('image')} className="btn btn-ghost btn-sm">Thêm ảnh</button>
                <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
                <span className="text-xs font-semibold text-muted">Đoạn hay dùng:</span>
                {DOAN_HAY_DUNG.map((d) => (
                  <button key={d.ten} type="button" onClick={() => themDoan(d.value)} className="btn btn-ghost btn-sm">{d.ten}</button>
                ))}
              </div>
            </fieldset>
            {trong.length > 0 && <p role="status" className="rounded-lg bg-brand-faint px-3 py-2 text-xs text-brand-text">Còn {trong.length} chỗ chưa điền: {trong.join(' ')}</p>}
            <p className="text-xs text-muted">Bộ sưu tập, biểu mẫu, hộp quà tặng chưa thêm được ở đây. Zalo chưa mở cho tích hợp, bạn thêm trên web Zalo OA sau khi bài được tạo.</p>
          </div>

          <aside aria-label="Xem trước bài" className="min-w-0 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-210px)] lg:self-start lg:overflow-y-auto">
            <p className="mb-2 text-sm font-semibold">Xem trước</p>
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 text-[0.9375rem] leading-relaxed">
              {laHttps(bia) && <img src={bia.trim()} alt="" referrerPolicy="no-referrer" className="aspect-[16/9] w-full rounded-lg border border-line object-cover" />}
              <h3 className="break-words text-lg font-semibold leading-snug">{tieuDe.trim() ? <Cho chu={tieuDe} v={bien} /> : '(Chưa có tiêu đề)'}</h3>
              <p className="text-xs text-muted">{tacGia.trim() ? <>Tác giả: <Cho chu={tacGia} v={bien} /></> : ''}</p>
              {moTa.trim() && <p className="break-words font-semibold"><Cho chu={moTa} v={bien} /></p>}
              {khoi.map((k) =>
                !k.value.trim() ? null : k.type === 'text' ? (
                  <p key={k.id} className="whitespace-pre-line break-words"><Cho chu={k.value} v={bien} /></p>
                ) : laHttps(k.value) ? (
                  <img key={k.id} src={k.value.trim()} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full rounded-lg border border-line" />
                ) : (
                  <p key={k.id} className="text-xs text-brand-text">Link ảnh chưa hợp lệ</p>
                ),
              )}
            </div>
          </aside>
        </div>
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
          <p className="text-sm">Tiêu đề, mô tả và nội dung đang soạn sẽ được thay bằng mẫu này. Tác giả, ảnh bìa và thông tin ở ô Điền nhanh được giữ nguyên.</p>
        </Modal>
      )}
    </Modal>
  );
}

/** Chữ đã thay chỗ trống; chỗ chưa điền được tô nổi để sale thấy ngay. */
function Cho({ chu, v }: { chu: string; v: Record<string, string> }) {
  return (
    <>
      {tachCho(chu, v).map((p, i) =>
        p.trong ? <mark key={i} className="rounded bg-brand-faint px-1 font-semibold text-brand-text">{p.text}</mark> : <span key={i}>{p.text}</span>,
      )}
    </>
  );
}
