import { useEffect, useId, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { ChonKhach, type Khach } from '@/components/ChonKhach';
import { Modal, useThongBao } from '@/components/ui';
import { fetcher } from '@/lib/api';
import { GIAY_THU_HOI, useHenGui } from '@/lib/hen-gui';
import { CHANNEL } from '@/lib/labels';
import type { Channel } from '@/lib/types';

/**
 * Gửi bài viết Zalo cho khách (chủ dự án chốt giao diện 2026-12-08): lời chào có {tên khách}, xem trước đúng như khách thấy trên Zalo
 * (thẻ có ảnh bìa, tiêu đề, mô tả như tin quảng cáo), bước xem lại để sửa tên gọi từng khách, gửi sau 10 giây (thu hồi được trong lúc chờ).
 */
export type BaiChon = { id: string; title: string; link: string; thumb: string | null };
export type KhachMot = { id: string; ten: string; kenh: Channel };
type ChiTiet = { description: string; cover: string | null };

export const SO_BAI_TOI_DA = 10;
const TEN = '{tên khách}';
const CHAO_MAC_DINH = `Chào ${TEN}, BenThanh Tourist gửi bạn bài viết mới, mời bạn xem thử nhé:`;
const LOI_CHAO_TOI_DA = 300;
const chaoCho = (mau: string, ten: string) => mau.split(TEN).join(ten.replace(/\s+/g, ' ').trim() || 'bạn').trim();
const CACH: Record<'card' | 'link', string> = { card: 'Thẻ bài viết (như quảng cáo)', link: 'Tin nhắn kèm link' };

/** Thẻ bài trên Zalo: nền tối như ứng dụng Zalo, ảnh bìa, tiêu đề đậm, mô tả tối đa 5 dòng (bài không có mô tả thì backend lấy đoạn đầu nội dung). */
function TheZalo({ bai }: { bai: BaiChon }) {
  const { data } = useSWR<ChiTiet>(`/broadcasts/articles/${encodeURIComponent(bai.id)}`, fetcher, { revalidateOnFocus: false, shouldRetryOnError: false });
  const bia = data?.cover ?? bai.thumb;
  return (
    <div className="w-full max-w-[19rem] overflow-hidden rounded-xl bg-[#2b2d31] text-[#f2f3f5]">
      <div className="aspect-[16/9] w-full bg-[#3a3c42]">{bia && <img src={bia} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />}</div>
      <p className="line-clamp-3 break-words px-3 pt-2.5 text-[0.9375rem] font-semibold leading-snug">{bai.title || '(Không có tiêu đề)'}</p>
      {data?.description ? <p className="line-clamp-5 break-words px-3 pb-2.5 pt-1.5 text-sm leading-snug text-[#dfe1e5]">{data.description}</p> : <div className="pb-2.5" />}
      <p className="border-t border-white/10 py-2 text-center text-[0.8125rem] font-semibold text-[#6aa8ff]">Xem bài viết</p>
    </div>
  );
}

function XemTruocZalo({ bai, chao, kieu }: { bai: BaiChon[]; chao: string; kieu: 'card' | 'link' }) {
  const tin = 'max-w-[85%] whitespace-pre-line break-words rounded-xl bg-[#2b2d31] px-3 py-2 text-sm text-[#f2f3f5]';
  return (
    <div className="flex max-h-[28rem] flex-col items-start gap-2 overflow-y-auto rounded-xl bg-[#1e1f22] p-3">
      <p className="flex items-center gap-2 text-xs text-[#c9cbd1]">
        <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-brand text-[0.625rem] font-bold text-white">BTT</span>
        BenThanh Tourist
      </p>
      {kieu === 'card' ? (
        <>
          {chao && <p className={tin}>{chao}</p>}
          {bai.map((b) => <TheZalo key={b.id} bai={b} />)}
        </>
      ) : (
        <p className={tin}>
          {[chao, ...bai.map((b) => `${b.title}\n${b.link}`)].filter(Boolean).join('\n\n')}
        </p>
      )}
    </div>
  );
}

/** Phần gửi: lời chào, cách gửi, xem trước, chọn khách (hoặc một khách cố định khi gửi từ hội thoại), rồi xem lại và gửi. */
export function GuiBaiPanel({ bai, motKhach, onDaHen, onSan }: { bai: BaiChon[]; motKhach?: KhachMot; onDaHen: () => void; onSan?: (s: { moXemLai: () => void; soKhach: number }) => void }) {
  const [chon, setChon] = useState<Map<string, Khach>>(new Map());
  const [chao, setChao] = useState(CHAO_MAC_DINH);
  const [kieu, setKieu] = useState<'card' | 'link'>('card');
  const [xemLai, setXemLai] = useState(false);
  const oChao = useRef<HTMLTextAreaElement>(null);
  const ma = useId();
  const nguoiNhan: KhachMot[] = useMemo(
    () => (motKhach ? [motKhach] : [...chon.values()].map((k) => ({ id: k.id, ten: k.customer.name, kenh: k.channel }))),
    [motKhach, chon],
  );
  const tenXem = nguoiNhan[0]?.ten ?? 'Minh';
  const chenTen = () => {
    const t = oChao.current;
    const p = t?.selectionStart ?? chao.length;
    const q = t?.selectionEnd ?? p;
    const moi = (chao.slice(0, p) + TEN + chao.slice(q)).slice(0, LOI_CHAO_TOI_DA);
    setChao(moi);
    requestAnimationFrame(() => { t?.focus(); t?.setSelectionRange(p + TEN.length, p + TEN.length); });
  };
  const soZalo = nguoiNhan.filter((k) => k.kenh === 'ZALO').length;
  const soKhach = nguoiNhan.length;
  const [hopTB, thongBao] = useThongBao();
  const moXemLai = () => (nguoiNhan.length && bai.length ? setXemLai(true) : thongBao('Chưa chọn khách', 'Bạn tick ít nhất một khách trong danh sách rồi bấm lại nhé.'));
  useEffect(() => { onSan?.({ moXemLai: () => setXemLai(true), soKhach }); }, [soKhach]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <label htmlFor={`${ma}-chao`} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium">
              Lời chào gửi trước bài <span className="text-xs font-normal text-muted">Không bắt buộc · {chao.length}/{LOI_CHAO_TOI_DA}</span>
            </label>
            <textarea id={`${ma}-chao`} ref={oChao} value={chao} maxLength={LOI_CHAO_TOI_DA} onChange={(e) => setChao(e.target.value)} className="min-h-24 w-full resize-y rounded-lg border border-field bg-surface px-3 py-2 text-sm leading-relaxed" />
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <button type="button" onClick={chenTen} className="btn btn-soft btn-sm">+ Chèn {TEN}</button>
              <span className="text-xs text-muted">Tự đổi thành tên gọi của từng khách, sửa được ở bước xem lại.</span>
            </div>
          </div>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Cách gửi trên Zalo</legend>
            <div className="flex flex-col gap-2">
              {([
                ['card', CACH.card, 'Ảnh bìa, tiêu đề, mô tả và nút "Xem bài viết". Mỗi bài là một tin truyền thông, trừ hạn mức tin của gói OA.'],
                ['link', CACH.link, 'Một tin chữ có lời chào và link từng bài. Miễn phí trong 48 giờ từ lần cuối khách nhắn.'],
              ] as const).map(([k, ten, moTa]) => (
                <label key={k} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${kieu === k ? 'border-brand-button bg-brand-faint' : 'border-line bg-surface hover:bg-fill'}`}>
                  <input type="radio" name={`${ma}-kieu`} checked={kieu === k} onChange={() => setKieu(k)} className="mt-0.5 size-[18px] shrink-0 accent-[var(--color-brand-button)]" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{ten}</span>
                    <span className="block text-xs text-muted">{moTa}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">Khách Facebook, Web, App luôn nhận tin chữ kèm link.</p>
          </fieldset>
        </div>
        <div className="min-w-0">
          <p className="mb-1.5 text-sm font-medium">Khách thấy trên Zalo <span className="font-normal text-muted">(xem như {tenXem})</span></p>
          <XemTruocZalo bai={bai} chao={chaoCho(chao, tenXem)} kieu={kieu} />
        </div>
      </div>

      {motKhach ? (
        <p className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
          Gửi cho <strong className="min-w-0 truncate">{motKhach.ten}</strong>
          <span className={`shrink-0 rounded-md px-1.5 py-px text-[0.6875rem] font-semibold ${CHANNEL[motKhach.kenh].className}`}>{CHANNEL[motKhach.kenh].short}</span>
        </p>
      ) : (
        <ChonKhach chon={chon} setChon={setChon} moTa="Tick khách để gửi, tối đa 500 khách mỗi lần. Chọn tất cả để gửi toàn bộ." />
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-page px-4 py-3">
        <p className="min-w-0 flex-1 basis-56 text-sm">
          {nguoiNhan.length ? (
            <>
              Gửi <strong>{bai.length} bài</strong> cho <strong>{nguoiNhan.length === 1 ? nguoiNhan[0].ten : `${nguoiNhan.length} khách`}</strong>
              {kieu === 'card' && soZalo > 0 && <span className="block text-xs text-muted">Zalo: {bai.length} × {soZalo} khách = {bai.length * soZalo} tin truyền thông</span>}
            </>
          ) : (
            <span className="text-muted">Chưa chọn khách nào.</span>
          )}
        </p>
        {!onSan && <button type="button" onClick={moXemLai} className="btn btn-primary max-sm:w-full">Xem lại và gửi</button>}
      </div>

      {hopTB}
      {xemLai && (
        <XemLaiDialog
          bai={bai}
          khach={nguoiNhan}
          chao={chao}
          kieu={kieu}
          onClose={() => setXemLai(false)}
          onDaHen={() => { setXemLai(false); setChon(new Map()); onDaHen(); }}
        />
      )}
    </div>
  );
}

function XemLaiDialog({ bai, khach, chao, kieu, onClose, onDaHen }: { bai: BaiChon[]; khach: KhachMot[]; chao: string; kieu: 'card' | 'link'; onClose: () => void; onDaHen: () => void }) {
  const henGui = useHenGui();
  const [tenGoi, setTenGoi] = useState<Map<string, string>>(() => new Map(khach.map((k) => [k.id, k.ten])));
  const coTen = chao.includes(TEN);
  const gui = () => {
    const names: Record<string, string> = {};
    for (const k of khach) {
      const t = (tenGoi.get(k.id) ?? '').trim();
      if (t !== k.ten) names[k.id] = t;
    }
    henGui({
      bai,
      khach,
      cachGui: CACH[kieu],
      body: { articles: bai.map((b) => ({ id: b.id, title: b.title, link: b.link })), conversationIds: khach.map((k) => k.id), greeting: chao.trim(), mode: kieu, ...(coTen ? { names } : {}) },
    });
    onDaHen();
  };
  return (
    <Modal title="Xem lại trước khi gửi" onClose={onClose} width={760}>
      <div className="flex flex-col gap-4">
        <section>
          <h3 className="mb-2 text-sm font-semibold">{bai.length} bài viết · {CACH[kieu]}</h3>
          <ul className="flex flex-col gap-1.5">
            {bai.map((b) => <li key={b.id} className="break-words rounded-md bg-page px-3 py-2 text-sm">{b.title || '(Không có tiêu đề)'}</li>)}
          </ul>
        </section>
        {coTen ? (
          <section>
            <h3 className="text-sm font-semibold">Tên gọi từng khách</h3>
            <p className="mb-2 text-xs text-muted">Thay cho {TEN} trong lời chào. Để trống thì gọi là "bạn".</p>
            <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
              {khach.map((k) => (
                <li key={k.id} className="flex items-center gap-2">
                  <label htmlFor={`ten-${k.id}`} className="w-2/5 min-w-0 truncate text-sm text-muted" title={k.ten}>{k.ten}</label>
                  <input
                    id={`ten-${k.id}`}
                    value={tenGoi.get(k.id) ?? ''}
                    maxLength={60}
                    onChange={(e) => { const v = e.target.value; setTenGoi((m) => new Map(m).set(k.id, v)); }}
                    className="min-h-10 min-w-0 flex-1 rounded-lg border border-field bg-surface px-3 text-sm"
                  />
                </li>
              ))}
            </ul>
            {khach[0] && <p className="mt-2 rounded-md bg-page px-3 py-2 text-xs text-muted">Ví dụ {khach[0].ten} nhận: "{chaoCho(chao, tenGoi.get(khach[0].id) ?? '')}"</p>}
          </section>
        ) : (
          <p className="text-sm">Gửi cho <strong>{khach.length === 1 ? khach[0].ten : `${khach.length} khách`}</strong>.</p>
        )}
        <p className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-muted">
          Bấm Gửi thì góc dưới bên phải đếm lùi {GIAY_THU_HOI} giây, trong lúc đó bấm X để thu hồi. Hết {GIAY_THU_HOI} giây tin đi tới khách và không thu hồi được nữa.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary">Quay lại</button>
          <button type="button" onClick={gui} className="btn btn-primary">Gửi</button>
        </div>
      </div>
    </Modal>
  );
}

/** Hộp gửi nhiều bài (chế độ gửi đồng loạt, hoặc từ hội thoại): danh sách bài đã chọn ở trên, phần gửi ở dưới. */
export function GuiBaiModal({ bai, motKhach, onClose, onDaHen }: { bai: BaiChon[]; motKhach?: KhachMot; onClose: () => void; onDaHen: () => void }) {
  const [ds, setDs] = useState(bai);
  return (
    <Modal title={`Gửi ${ds.length} bài viết cho ${motKhach ? motKhach.ten : 'khách'}`} onClose={onClose} width={960}>
      <section aria-label="Bài viết sẽ gửi" className="mb-4">
        <ul className="grid gap-2 sm:grid-cols-2">
          {ds.map((b) => (
            <li key={b.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2">
              <span className="size-12 shrink-0 overflow-hidden rounded-md bg-fill">{b.thumb && <img src={b.thumb} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />}</span>
              <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium">{b.title || '(Không có tiêu đề)'}</span>
              {ds.length > 1 && (
                <button type="button" onClick={() => setDs((x) => x.filter((y) => y.id !== b.id))} aria-label={`Bỏ bài ${b.title}`} className="btn btn-ghost btn-icon btn-sm shrink-0">
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M6 18 18 6" /></svg>
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <GuiBaiPanel bai={ds} motKhach={motKhach} onDaHen={onDaHen} />
    </Modal>
  );
}
