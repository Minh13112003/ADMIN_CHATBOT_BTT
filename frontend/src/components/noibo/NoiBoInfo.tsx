import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { ErrorText, inputClass, Modal, primaryClass, secondaryClass, dangerClass, Switch } from '../ui';
import { del, fetcher, linkTep, loiCua, patch, post, postForm } from '@/lib/api';
import { gioTin } from '@/lib/labels';
import { laEmail, quanLyDuoc, tenGoi, TEN_VAI_TRO, type ChiTietNoiBo, type NguoiNoiBo, type NguoiTimThay } from '@/lib/noibo';
import { AnhChat } from './NoiBoList';

type Tep = { id: string; url: string; type: string; name: string; size: number; createdAt: string; senderName: string };

/** Cột thông tin hội thoại nội bộ: thành viên, quyền Chủ nhóm / Phó nhóm, tắt thông báo, tạo nhóm, tin đã ghim, ảnh và file. */
export function NoiBoInfo({ chat, meId, onClose, onJump, onOpen, onLeft }: { chat: ChiTietNoiBo; meId: string; onClose: () => void; onJump: (messageId: string) => void; onOpen: (chatId: string) => void; onLeft: () => void }) {
  const [hop, setHop] = useState<null | 'nhom' | 'them' | 'chuyen' | 'roi' | 'giaitan' | 'ten' | { xoa: NguoiNoiBo }>(null);
  const [loi, setLoi] = useState('');
  const tep = useSWR<Tep[]>(`/noi-bo/chats/${chat.id}/files`, fetcher);
  const chonAnh = useRef<HTMLInputElement>(null);
  const ql = quanLyDuoc(chat.myRole);
  const chu = chat.myRole === 'OWNER';
  const goi = async (p: Promise<unknown>) => {
    setLoi('');
    try {
      await p;
    } catch (e) {
      setLoi(loiCua(e));
    }
  };
  const doiAnh = (f: File | undefined) => {
    if (!f) return;
    const form = new FormData();
    form.append('avatar', f);
    void goi(postForm(`/noi-bo/chats/${chat.id}/avatar`, form));
  };
  const thuTu = { OWNER: 0, DEPUTY: 1, MEMBER: 2 } as const;
  const anh = tep.data?.filter((t) => t.type.startsWith('image/')) ?? [];
  const file = tep.data?.filter((t) => !t.type.startsWith('image/')) ?? [];

  return (
    <aside aria-label="Thông tin hội thoại nội bộ" className="flex min-h-0 w-full flex-col border-l border-line bg-surface max-lg:fixed max-lg:inset-0 max-lg:z-40 lg:w-[320px] lg:shrink-0">
      <div className="flex min-h-16 items-center justify-between border-b border-line px-4">
        <h2 className="text-base font-semibold">Thông tin</h2>
        <button type="button" onClick={onClose} aria-label="Đóng thông tin" className="btn btn-ghost btn-icon"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M6 18 18 6" /></svg></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="text-center">
          {chat.isGroup && ql ? (
            <>
              <input ref={chonAnh} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { doiAnh(e.target.files?.[0]); e.target.value = ''; }} />
              <button type="button" onClick={() => chonAnh.current?.click()} aria-label="Đổi ảnh nhóm" title="Đổi ảnh nhóm" className="mx-auto block rounded-full">
                <AnhChat ten={chat.name} anh={chat.avatarUrl} nhom className="size-20 text-2xl" />
              </button>
            </>
          ) : (
            <AnhChat ten={chat.name} anh={chat.avatarUrl} nhom={chat.isGroup} className="mx-auto size-20 text-2xl" />
          )}
          <p className="mt-2 text-lg font-semibold">{chat.name}</p>
          {chat.other && <p className="text-sm text-muted">{[chat.other.email, chat.other.position].filter(Boolean).join(' · ')}</p>}
          {chat.isGroup && ql && <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => setHop('ten')}>Đổi tên nhóm</button>}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {!chat.isGroup && chat.other && (
            <button type="button" className={`${primaryClass} w-full`} onClick={() => setHop('nhom')}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" /></svg>
              Tạo nhóm với {tenGoi(chat.other.fullName)}
            </button>
          )}
          <div className="rounded-xl border border-line px-3 py-2">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <span className="text-sm font-medium">Tắt thông báo</span>
              <Switch checked={chat.muted} label="Tắt thông báo" onChange={(v) => void goi(patch(`/noi-bo/chats/${chat.id}/me`, { muted: v }))} />
            </div>
            {chat.isGroup && <p className="mt-1 text-xs text-muted">Vẫn báo khi có người @ bạn hoặc @Tất cả.</p>}
          </div>
        </div>
        <ErrorText>{loi}</ErrorText>

        {chat.isGroup && (
          <section className="mt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Thành viên ({chat.members.length})</h3>
              {ql && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHop('them')}>Thêm</button>}
            </div>
            <ul className="mt-1">
              {[...chat.members].sort((a, b) => thuTu[a.role] - thuTu[b.role]).map((m) => (
                <li key={m.id} className="flex min-h-12 items-center gap-2 py-1">
                  <AnhChat ten={m.fullName} anh={m.avatarUrl} className="size-9 text-sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{m.fullName}{m.id === meId ? ' (bạn)' : ''}</span>
                    {m.role !== 'MEMBER' && <span className={`mt-0.5 inline-block rounded-md px-1.5 text-[0.6875rem] font-semibold ${m.role === 'OWNER' ? 'bg-brand-soft text-brand-text' : 'bg-fill text-ink'}`}>{TEN_VAI_TRO[m.role]}</span>}
                  </span>
                  {m.id !== meId && m.role !== 'OWNER' && chu && (
                    <button type="button" className="btn btn-secondary btn-sm shrink-0" onClick={() => void goi(patch(`/noi-bo/chats/${chat.id}/members/${m.id}`, { role: m.role === 'DEPUTY' ? 'MEMBER' : 'DEPUTY' }))}>{m.role === 'DEPUTY' ? 'Bỏ phó' : 'Làm phó'}</button>
                  )}
                  {m.id !== meId && ((chu && m.role !== 'OWNER') || (chat.myRole === 'DEPUTY' && m.role === 'MEMBER')) && (
                    <button type="button" aria-label={`Xoá ${m.fullName} khỏi nhóm`} title="Xoá khỏi nhóm" className="btn btn-ghost btn-icon btn-sm shrink-0 text-muted" onClick={() => setHop({ xoa: m })}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M6 18 18 6" /></svg></button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-muted">
              {chu ? 'Bạn là Chủ nhóm: thêm, xoá người, đổi tên, ảnh, chọn Phó nhóm, chuyển chủ nhóm, giải tán.' : chat.myRole === 'DEPUTY' ? 'Bạn là Phó nhóm: thêm, xoá thành viên thường, đổi tên, ảnh nhóm.' : 'Bạn là thành viên.'}
            </p>
          </section>
        )}

        <section className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Tin đã ghim</h3>
          {chat.pinned.length ? (
            <ul className="mt-1">
              {chat.pinned.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onJump(p.id)} className="block min-h-11 w-full rounded-lg px-2 py-1.5 text-left hover:bg-fill">
                    <span className="block text-xs text-muted">{p.senderName} · {gioTin(p.createdAt)}</span>
                    <span className="line-clamp-2 text-sm">{p.text || p.attachment?.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted">Chưa ghim tin nào. Rê chuột (điện thoại: chạm) vào tin, bấm icon ghim.</p>
          )}
        </section>

        <section className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Ảnh, file đã gửi</h3>
          {tep.error ? (
            <p className="mt-1 text-sm text-brand-text">Không tải được danh sách file.</p>
          ) : !tep.data ? (
            <p className="mt-1 text-sm text-muted">Đang tải...</p>
          ) : !tep.data.length ? (
            <p className="mt-1 text-sm text-muted">Chưa có ảnh hay file nào.</p>
          ) : (
            <>
              {anh.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-1">
                  {anh.map((a) => (
                    <a key={a.id} href={linkTep(a.url)} target="_blank" rel="noreferrer" title={`${a.senderName} · ${gioTin(a.createdAt)}`} className="aspect-square overflow-hidden rounded-lg bg-fill">
                      <img src={linkTep(a.url)} alt={a.name} loading="lazy" className="size-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {file.length > 0 && (
                <ul className="mt-2">
                  {file.map((f) => (
                    <li key={f.id}>
                      <a href={linkTep(f.url)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-fill">
                        <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
                        <span className="shrink-0 text-xs text-muted">{gioTin(f.createdAt)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {chat.isGroup && (
          <section className="mt-6 flex flex-col gap-2">
            {chu && <button type="button" className={secondaryClass} onClick={() => setHop('chuyen')}>Chuyển chủ nhóm</button>}
            <button type="button" className={secondaryClass} onClick={() => (chu ? setLoi('Chủ nhóm muốn rời thì chuyển chủ nhóm cho người khác trước.') : setHop('roi'))}>Rời nhóm</button>
            {chu && <button type="button" className={dangerClass} onClick={() => setHop('giaitan')}>Giải tán nhóm</button>}
          </section>
        )}
      </div>

      {hop === 'nhom' && chat.other && <TaoNhomDialog voi={chat.other} meId={meId} onClose={() => setHop(null)} onDone={(id) => { setHop(null); onOpen(id); }} />}
      {hop === 'them' && <ThemThanhVienDialog chat={chat} onClose={() => setHop(null)} />}
      {hop === 'ten' && <DoiTenDialog chat={chat} onClose={() => setHop(null)} />}
      {hop === 'chuyen' && <ChuyenChuNhomDialog chat={chat} meId={meId} onClose={() => setHop(null)} />}
      {hop === 'roi' && <XacNhan tieuDe="Rời nhóm?" noiDung={`Bạn sẽ không nhận tin của nhóm "${chat.name}" nữa.`} nut="Rời nhóm" onClose={() => setHop(null)} lam={() => post(`/noi-bo/chats/${chat.id}/leave`)} onDone={onLeft} />}
      {hop === 'giaitan' && <XacNhan tieuDe="Giải tán nhóm?" noiDung={`Mọi thành viên sẽ không nhắn trong nhóm "${chat.name}" được nữa. Không hoàn tác được.`} nut="Giải tán" nguyHiem onClose={() => setHop(null)} lam={() => del(`/noi-bo/chats/${chat.id}`)} onDone={onLeft} />}
      {hop && typeof hop === 'object' && <XacNhan tieuDe={`Xoá ${hop.xoa.fullName} khỏi nhóm?`} noiDung="Người này sẽ không xem được tin của nhóm nữa." nut="Xoá khỏi nhóm" nguyHiem onClose={() => setHop(null)} lam={() => del(`/noi-bo/chats/${chat.id}/members/${hop.xoa.id}`)} />}
    </aside>
  );
}

function XacNhan({ tieuDe, noiDung, nut, nguyHiem, onClose, lam, onDone }: { tieuDe: string; noiDung: string; nut: string; nguyHiem?: boolean; onClose: () => void; lam: () => Promise<unknown>; onDone?: () => void }) {
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  return (
    <Modal
      title={tieuDe}
      onClose={onClose}
      width={440}
      footer={
        <>
          <button type="button" className={`${secondaryClass} ml-auto`} onClick={onClose}>Huỷ</button>
          <button
            type="button"
            disabled={dang}
            className={nguyHiem ? dangerClass : primaryClass}
            onClick={async () => {
              setDang(true);
              setLoi('');
              try {
                await lam();
                onClose();
                onDone?.();
              } catch (e) {
                setLoi(loiCua(e));
                setDang(false);
              }
            }}
          >
            {dang ? 'Đang làm...' : nut}
          </button>
        </>
      }
    >
      <p className="text-sm">{noiDung}</p>
      <ErrorText>{loi}</ErrorText>
    </Modal>
  );
}

/** Chọn người: những người đã từng chung hội thoại, hoặc gõ ĐÚNG Gmail để thêm người mới. */
function ChonNguoi({ boQua, chon, setChon }: { boQua: string[]; chon: NguoiNoiBo[]; setChon: (v: NguoiNoiBo[]) => void }) {
  const [q, setQ] = useState('');
  const [tu, setTu] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTu(q.trim().toLowerCase()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const danhBa = useSWR<NguoiNoiBo[]>('/noi-bo/contacts', fetcher);
  const email = laEmail(tu) ? tu : null;
  const tim = useSWR<NguoiTimThay | null>(email ? `/noi-bo/users/find?email=${encodeURIComponent(email)}` : null, fetcher);
  const [them, setThem] = useState<NguoiNoiBo[]>([]);
  useEffect(() => {
    const n = tim.data;
    if (n && !boQua.includes(n.id)) {
      setThem((ds) => (ds.some((x) => x.id === n.id) ? ds : [...ds, n]));
      if (!chon.some((x) => x.id === n.id)) setChon([...chon, n]);
      setQ('');
    }
    // Chỉ chạy khi có kết quả tìm mới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tim.data]);
  const ds = [...(danhBa.data ?? []), ...them].filter((n, i, a) => !boQua.includes(n.id) && a.findIndex((x) => x.id === n.id) === i);
  const bat = (n: NguoiNoiBo, v: boolean) => setChon(v ? [...chon, n] : chon.filter((x) => x.id !== n.id));
  return (
    <div className="flex flex-col gap-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Thêm người mới: gõ đúng Gmail" aria-label="Gmail đồng nghiệp" className={inputClass} autoComplete="off" />
      {email && !tim.isLoading && tim.data === null && <p className="text-sm text-muted">Không thấy đồng nghiệp nào có Gmail này.</p>}
      {danhBa.error ? (
        <p className="text-sm text-brand-text">Không tải được danh sách đồng nghiệp.</p>
      ) : !danhBa.data ? (
        <p className="text-sm text-muted">Đang tải...</p>
      ) : !ds.length ? (
        <p className="rounded-lg bg-fill p-3 text-sm text-muted">Chưa có ai khác trong danh sách. Gõ đúng Gmail để thêm người.</p>
      ) : (
        <ul className="max-h-72 overflow-y-auto">
          {ds.map((n) => (
            <li key={n.id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-fill">
                <input type="checkbox" checked={chon.some((x) => x.id === n.id)} onChange={(e) => bat(n, e.target.checked)} className="size-5 accent-[var(--color-brand)]" />
                <AnhChat ten={n.fullName} anh={n.avatarUrl} className="size-9 text-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{n.fullName}</span>
                  <span className="block truncate text-xs text-muted">{n.email}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Tạo nhóm từ chat 1-1: mình và người đang chat có sẵn, thêm ít nhất 1 người (nhóm tối thiểu 3). Tên không bắt buộc. */
function TaoNhomDialog({ voi, meId, onClose, onDone }: { voi: NguoiNoiBo; meId: string; onClose: () => void; onDone: (id: string) => void }) {
  const { data: me } = useSWR<{ fullName: string }>('/auth/me', fetcher);
  const [ten, setTen] = useState('');
  const [chon, setChon] = useState<NguoiNoiBo[]>([]);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const macDinh = [me?.fullName ?? '', voi.fullName, ...chon.map((c) => c.fullName)].filter(Boolean).map(tenGoi).join(', ');
  return (
    <Modal
      title="Tạo nhóm"
      subtitle="Nhóm tối thiểu 3 người. Bạn là Chủ nhóm."
      onClose={onClose}
      width={480}
      footer={
        <>
          <span className="text-sm text-muted">{chon.length + 2} người</span>
          <button type="button" className={`${secondaryClass} ml-auto`} onClick={onClose}>Huỷ</button>
          <button
            type="button"
            disabled={dang || chon.length < 1}
            className={primaryClass}
            onClick={async () => {
              setDang(true);
              setLoi('');
              try {
                const r = await post<{ id: string }>('/noi-bo/groups', { memberIds: [voi.id, ...chon.map((c) => c.id)], ...(ten.trim() ? { name: ten.trim() } : {}) });
                onDone(r.id);
              } catch (e) {
                setLoi(loiCua(e));
                setDang(false);
              }
            }}
          >
            {dang ? 'Đang tạo...' : 'Tạo nhóm'}
          </button>
        </>
      }
    >
      <label className="block text-sm font-medium">
        Tên nhóm <span className="font-normal text-muted">(không bắt buộc)</span>
        <input value={ten} onChange={(e) => setTen(e.target.value)} maxLength={60} placeholder={`Để trống: ${macDinh}`} className={`${inputClass} mt-1`} />
      </label>
      <p className="mt-4 text-sm font-medium">Có sẵn trong nhóm</p>
      <ul className="mt-1">
        {[{ id: meId, fullName: `${me?.fullName ?? 'Bạn'} (bạn, Chủ nhóm)`, avatarUrl: null }, voi].map((n) => (
          <li key={n.id} className="flex min-h-11 items-center gap-3 px-2">
            <input type="checkbox" checked disabled aria-label={n.fullName} className="size-5 accent-[var(--color-brand)]" />
            <AnhChat ten={n.fullName} anh={n.avatarUrl} className="size-9 text-sm" />
            <span className="text-sm">{n.fullName}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm font-medium">Thêm ít nhất 1 người nữa</p>
      <div className="mt-1"><ChonNguoi boQua={[meId, voi.id]} chon={chon} setChon={setChon} /></div>
      <ErrorText>{loi}</ErrorText>
    </Modal>
  );
}

function ThemThanhVienDialog({ chat, onClose }: { chat: ChiTietNoiBo; onClose: () => void }) {
  const [chon, setChon] = useState<NguoiNoiBo[]>([]);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  return (
    <Modal
      title="Thêm thành viên"
      onClose={onClose}
      width={480}
      footer={
        <>
          <button type="button" className={`${secondaryClass} ml-auto`} onClick={onClose}>Huỷ</button>
          <button
            type="button"
            disabled={dang || !chon.length}
            className={primaryClass}
            onClick={async () => {
              setDang(true);
              try {
                await post(`/noi-bo/chats/${chat.id}/members`, { userIds: chon.map((c) => c.id) });
                onClose();
              } catch (e) {
                setLoi(loiCua(e));
                setDang(false);
              }
            }}
          >
            {dang ? 'Đang thêm...' : chon.length ? `Thêm ${chon.length} người` : 'Thêm'}
          </button>
        </>
      }
    >
      <ChonNguoi boQua={chat.members.map((m) => m.id)} chon={chon} setChon={setChon} />
      <ErrorText>{loi}</ErrorText>
    </Modal>
  );
}

function DoiTenDialog({ chat, onClose }: { chat: ChiTietNoiBo; onClose: () => void }) {
  const [ten, setTen] = useState(chat.customName ?? '');
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const macDinh = chat.members.map((m) => tenGoi(m.fullName)).join(', ');
  return (
    <Modal
      title="Đổi tên nhóm"
      onClose={onClose}
      width={440}
      footer={
        <>
          <button type="button" className={`${secondaryClass} ml-auto`} onClick={onClose}>Huỷ</button>
          <button
            type="button"
            disabled={dang}
            className={primaryClass}
            onClick={async () => {
              setDang(true);
              try {
                await patch(`/noi-bo/chats/${chat.id}`, { name: ten.trim() || null });
                onClose();
              } catch (e) {
                setLoi(loiCua(e));
                setDang(false);
              }
            }}
          >
            Lưu
          </button>
        </>
      }
    >
      <input autoFocus value={ten} onChange={(e) => setTen(e.target.value)} maxLength={60} placeholder={`Để trống: ${macDinh}`} aria-label="Tên nhóm" className={inputClass} />
      <p className="mt-2 text-xs text-muted">Để trống thì nhóm hiện tên các thành viên.</p>
      <ErrorText>{loi}</ErrorText>
    </Modal>
  );
}

function ChuyenChuNhomDialog({ chat, meId, onClose }: { chat: ChiTietNoiBo; meId: string; onClose: () => void }) {
  const [chon, setChon] = useState<string | null>(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  return (
    <Modal
      title="Chuyển chủ nhóm"
      subtitle="Sau khi chuyển, bạn thành thành viên thường."
      onClose={onClose}
      width={440}
      footer={
        <>
          <button type="button" className={`${secondaryClass} ml-auto`} onClick={onClose}>Huỷ</button>
          <button
            type="button"
            disabled={dang || !chon}
            className={primaryClass}
            onClick={async () => {
              setDang(true);
              try {
                await post(`/noi-bo/chats/${chat.id}/transfer`, { userId: chon });
                onClose();
              } catch (e) {
                setLoi(loiCua(e));
                setDang(false);
              }
            }}
          >
            Chuyển
          </button>
        </>
      }
    >
      <ul>
        {chat.members.filter((m) => m.id !== meId).map((m) => (
          <li key={m.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-fill">
              <input type="radio" name="chu-nhom-moi" checked={chon === m.id} onChange={() => setChon(m.id)} className="size-5 accent-[var(--color-brand)]" />
              <AnhChat ten={m.fullName} anh={m.avatarUrl} className="size-9 text-sm" />
              <span className="text-sm">{m.fullName}{m.role === 'DEPUTY' ? ' · Phó nhóm' : ''}</span>
            </label>
          </li>
        ))}
      </ul>
      <ErrorText>{loi}</ErrorText>
    </Modal>
  );
}
