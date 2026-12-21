import { useMemo, useState } from "react";
import { Link } from "react-router";
import useSWR from "swr";
import { AnhKhach, Dialog, ErrorText, Segmented } from "@/components/ui";
import { Icon } from "@/components/icons";
import { fetcher, loiCua, patch } from "@/lib/api";
import { CHANNEL } from "@/lib/labels";
import type { Conversation, ConversationList } from "@/lib/types";

/*
 * Lịch hẹn nhắc (giao diện mới 2026-12-01, chủ dự án yêu cầu "dễ nhìn"): dải 7 ngày để lọc, 3 ô số liệu có màu,
 * thẻ hẹn xếp lưới với khối giờ to; hẹn quá hạn viền đỏ + "trễ bao lâu". Chỉ xem, dời, xong hẹn;
 * đặt hẹn mới làm trong hội thoại của từng khách (chốt 2026-12-01).
 */

const VN = "Asia/Ho_Chi_Minh";
const dayKey = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: VN, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};
const nextMorning = () => {
  const [year, month, day] = dayKey(new Date()).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1, 2));
};
const gio = (iso: string) => new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: VN }).format(new Date(iso));
const ngayNgan = (iso: string) => new Intl.DateTimeFormat("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: VN }).format(new Date(iso));
/** "trễ 25 phút", "trễ 3 giờ", "trễ 2 ngày". */
function treBaoLau(iso: string) {
  const phut = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (phut < 60) return `trễ ${phut} phút`;
  if (phut < 24 * 60) return `trễ ${Math.round(phut / 60)} giờ`;
  return `trễ ${Math.round(phut / 1440)} ngày`;
}

type Nhom = { key: string; title: string; hint: string; tone: "red" | "brand" | "blue" | "gray"; rows: Conversation[] };
const MAU: Record<Nhom["tone"], { dot: string; head: string; card: string; time: string }> = {
  red: { dot: "bg-status-contact", head: "text-alert-ink", card: "border-alert-line shadow-[inset_4px_0_var(--color-status-contact)]", time: "bg-brand-faint text-alert-ink" },
  brand: { dot: "bg-amber-ink", head: "text-amber-ink", card: "border-amber-line shadow-[inset_4px_0_var(--color-amber-ink)]", time: "bg-auto-soft text-amber-ink" },
  blue: { dot: "bg-blue-ink", head: "text-blue-ink", card: "border-line", time: "bg-blue-soft text-blue-ink" },
  gray: { dot: "bg-off", head: "text-body", card: "border-line", time: "bg-fill text-body" },
};

export default function RemindersPage() {
  const { data, error, isLoading, mutate } = useSWR<ConversationList>("/conversations?followUp=1&take=500", fetcher, { refreshInterval: 60000 });
  const [day, setDay] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [reschedule, setReschedule] = useState<Conversation | null>(null);
  const today = dayKey(new Date());
  const tomorrow = dayKey(new Date(Date.now() + 86400_000));
  const [mode, setMode] = useState<"week" | "month">("week");
  const [off, setOff] = useState(0); // số tuần (hoặc tháng) lệch so với hiện tại: 0 = nay, 1 = kế tiếp, -1 = trước
  const dongKy = (m: "week" | "month", o: number) => { setMode(m); setOff(o); setDay(null); };
  /** Các ngày của kỳ đang xem (tuần: 7 ngày; tháng: lưới 5-6 hàng, kể cả ngày thừa của tháng kề bên). Toàn bộ tính theo lịch Việt Nam. */
  const ky = useMemo(() => {
    const [y, m, d] = today.split("-").map(Number);
    const ngay = (t: number) => new Date(t);
    const key = (t: Date) => t.toISOString().slice(0, 10);
    if (mode === "week") {
      const homNay = Date.UTC(y, m - 1, d);
      const thuHai = homNay - ((new Date(homNay).getUTCDay() + 6) % 7) * 86400_000 + off * 7 * 86400_000;
      const days = Array.from({ length: 7 }, (_, i) => ngay(thuHai + i * 86400_000));
      const dd = (t: Date) => `${String(t.getUTCDate()).padStart(2, "0")}/${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
      return { days, first: key(days[0]), last: key(days[6]), thang: -1, nhan: off === 0 ? "Tuần này" : off === 1 ? "Tuần sau" : off === -1 ? "Tuần trước" : `Tuần ${dd(days[0])} - ${dd(days[6])}` };
    }
    const dauThang = Date.UTC(y, m - 1 + off, 1);
    const soNgay = new Date(Date.UTC(y, m + off, 0)).getUTCDate();
    const lech = (new Date(dauThang).getUTCDay() + 6) % 7;
    const soO = Math.ceil((lech + soNgay) / 7) * 7;
    const days = Array.from({ length: soO }, (_, i) => ngay(dauThang - lech * 86400_000 + i * 86400_000));
    const t = new Date(dauThang);
    return { days, first: key(ngay(dauThang)), last: key(ngay(dauThang + (soNgay - 1) * 86400_000)), thang: t.getUTCMonth(), nhan: `Tháng ${t.getUTCMonth() + 1}/${t.getUTCFullYear()}` };
  }, [mode, off, today]);
  const keyNgay = (t: Date) => t.toISOString().slice(0, 10);

  const allItems = (data?.items ?? []).filter((c) => !!c.followUp).sort((a, b) => new Date(a.followUp!.at).getTime() - new Date(b.followUp!.at).getTime());
  const trongKy = (c: Conversation) => {
    const k = dayKey(new Date(c.followUp!.at));
    if (mode === "week") return off === 0 || (k >= ky.first && k <= ky.last); // tuần này: xem tất cả như trước
    return k <= ky.last && (off === 0 || k >= ky.first); // tháng này: kèm hẹn trễ của các tháng trước
  };
  const items = allItems.filter((c) => (day ? dayKey(new Date(c.followUp!.at)) === day : trongKy(c)));
  const soTheoNgay = new Map<string, number>();
  for (const c of allItems) soTheoNgay.set(dayKey(new Date(c.followUp!.at)), (soTheoNgay.get(dayKey(new Date(c.followUp!.at))) ?? 0) + 1);
  const quaHan = (c: Conversation) => new Date(c.followUp!.at).getTime() < Date.now();
  const overdueCount = allItems.filter(quaHan).length;
  const todayCount = allItems.filter((c) => dayKey(new Date(c.followUp!.at)) === today).length;
  const groups: Nhom[] = [
    { key: "late", title: "Quá hạn", hint: "Cần gọi hoặc nhắn khách ngay", tone: "red", rows: items.filter(quaHan) },
    { key: "today", title: "Hôm nay", hint: "Còn lại trong ngày", tone: "brand", rows: items.filter((c) => !quaHan(c) && dayKey(new Date(c.followUp!.at)) === today) },
    { key: "tomorrow", title: "Ngày mai", hint: "Chuẩn bị trước", tone: "blue", rows: items.filter((c) => dayKey(new Date(c.followUp!.at)) === tomorrow) },
    { key: "later", title: "Sắp tới", hint: "Từ ngày kia trở đi", tone: "gray", rows: items.filter((c) => dayKey(new Date(c.followUp!.at)) > tomorrow) },
  ];

  const update = async (id: string, at: Date | null) => {
    setBusy(id);
    setActionError("");
    try {
      await patch(`/conversations/${id}`, { followUpAt: at?.toISOString() ?? null });
      await mutate();
    } catch (err) {
      setActionError(loiCua(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="reminders-page mx-auto flex w-full min-w-0 max-w-[1440px] flex-col gap-5 px-8 py-6 max-[1199px]:px-6 max-md:px-4 max-md:py-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">Lịch hẹn nhắc</h1>
          <p className="mt-1 text-sm text-muted">Những khách cần liên hệ lại, xếp theo giờ hẹn.</p>
        </div>
        {/* Đặt hẹn chỉ trong hội thoại của từng khách (chủ dự án chốt 2026-12-01): cột thông tin khách → "Hẹn nhắc lại". */}
        <p className="flex max-w-[520px] items-start gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-muted">
          <Icon name="calendar" size={18} />
          <span>Thêm lịch hẹn: mở <Link to="/inbox" className="font-medium text-brand-text hover:underline">hội thoại</Link> của khách, bấm biểu tượng thông tin khách, chọn <strong className="font-medium text-ink">Hẹn nhắc lại</strong>.</span>
        </p>
      </header>

      <div className="grid grid-cols-3 gap-3 max-[700px]:gap-2">
        {[
          { label: "Quá hạn cần xử lý", value: overdueCount, icon: "alert" as const, cls: overdueCount ? "border-alert-line bg-brand-faint text-alert-ink" : "border-line bg-surface text-body" },
          { label: "Hẹn hôm nay", value: todayCount, icon: "clock" as const, cls: "border-amber-line bg-auto-soft text-amber-ink" },
          { label: "Tổng đang theo dõi", value: allItems.length, icon: "calendar" as const, cls: "border-line bg-surface text-blue-ink" },
        ].map((o) => (
          <div key={o.label} className={`flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 shadow-sm max-[700px]:px-3 max-[700px]:py-2.5 ${o.cls}`}>
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface/80 max-[700px]:hidden"><Icon name={o.icon} size={22} /></span>
            <span className="min-w-0">
              <strong className="block text-2xl leading-tight">{o.value}</strong>
              <span className="text-sm text-body max-[700px]:text-xs">{o.label}</span>
            </span>
          </div>
        ))}
      </div>

      <section aria-label="Chọn kỳ xem lịch" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<"week" | "month"> label="Xem theo" value={mode} onChange={(v) => dongKy(v, 0)} items={[{ key: "week", label: "Tuần" }, { key: "month", label: "Tháng" }]} />
          <div className="ml-auto flex items-center gap-1.5">
            <button type="button" className="btn btn-secondary btn-sm" aria-label={mode === "week" ? "Tuần trước" : "Tháng trước"} onClick={() => dongKy(mode, off - 1)}>&lsaquo;</button>
            <strong className="min-w-[120px] text-center text-sm">{ky.nhan}</strong>
            <button type="button" className="btn btn-secondary btn-sm" aria-label={mode === "week" ? "Tuần sau" : "Tháng sau"} onClick={() => dongKy(mode, off + 1)}>&rsaquo;</button>
            {off !== 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => dongKy(mode, 0)}>Về hôm nay</button>}
          </div>
        </div>

        {mode === "week" ? (
          <nav aria-label="Lọc theo ngày trong tuần" className="flex gap-2 overflow-x-auto pb-1">
            <button type="button" className="chip !min-h-[64px] shrink-0 !px-4" aria-pressed={!day} onClick={() => setDay(null)}>
              <span className="flex flex-col items-center"><span className="text-xs">{off === 0 ? "Tuần này" : "Cả tuần"}</span><strong className="text-base">Tất cả</strong></span>
            </button>
            {ky.days.map((d) => {
              const k = keyNgay(d);
              const so = soTheoNgay.get(k) ?? 0;
              return (
                <button key={k} type="button" aria-pressed={day === k} onClick={() => setDay(day === k ? null : k)} className={`chip relative !min-h-[64px] min-w-[72px] shrink-0 flex-1 !px-3 ${k === today ? "!border-brand" : ""}`}>
                  <span className="flex flex-col items-center leading-tight">
                    <span className="text-xs">{k === today ? "Hôm nay" : new Intl.DateTimeFormat("vi-VN", { weekday: "short", timeZone: "UTC" }).format(d)}</span>
                    <strong className="text-lg">{d.getUTCDate()}</strong>
                  </span>
                  {so > 0 && <span className="absolute -right-1 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-button px-1 text-[0.6875rem] font-bold text-white">{so}</span>}
                </button>
              );
            })}
          </nav>
        ) : (
          <div className="rounded-2xl border border-line bg-surface p-3 shadow-sm">
            <div className="mb-1 grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-muted">
              {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((t) => <span key={t}>{t}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {ky.days.map((d) => {
                const k = keyNgay(d);
                const so = soTheoNgay.get(k) ?? 0;
                const ngoai = d.getUTCMonth() !== ky.thang;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={day === k}
                    aria-label={`Ngày ${d.getUTCDate()}/${d.getUTCMonth() + 1}${so ? `, ${so} hẹn` : ""}`}
                    onClick={() => setDay(day === k ? null : k)}
                    className={`relative flex min-h-[52px] flex-col items-center justify-center rounded-xl border text-sm transition-colors hover:bg-fill max-md:min-h-11 ${day === k ? "border-brand bg-brand-soft font-bold text-brand-text" : k === today ? "border-brand font-semibold" : "border-line-soft"} ${ngoai ? "opacity-40" : ""}`}
                  >
                    <span>{d.getUTCDate()}</span>
                    {so > 0 && <span className="mt-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand-button px-1 text-[0.6875rem] font-bold leading-none text-white">{so}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {isLoading && !data && <p role="status" className="text-sm text-muted">Đang tải lịch hẹn...</p>}
      {error && (
        <div role="alert">
          <ErrorText>Không tải được lịch hẹn.</ErrorText>
          <button type="button" className="btn btn-secondary btn-sm mt-2" onClick={() => void mutate()}>Thử lại</button>
        </div>
      )}
      <ErrorText>{actionError}</ErrorText>
      {data && items.length === 0 && (
        <div className="grid place-items-center gap-2 rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
          <Icon name="calendar" size={28} />
          <p className="font-medium">{day ? "Không có hẹn nhắc trong ngày đã chọn." : off !== 0 || mode === "month" ? "Không có hẹn nhắc nào trong kỳ này." : "Chưa có hẹn nhắc nào."}</p>
          <p className="text-sm text-muted">Đặt hẹn trong hội thoại của khách, mục "Hẹn nhắc lại".</p>
        </div>
      )}

      {groups.filter((g) => g.rows.length).map((g) => (
        <section key={g.key} aria-labelledby={`hen-${g.key}`} className="flex flex-col gap-3">
          <h2 id={`hen-${g.key}`} className={`flex items-center gap-2.5 text-base font-bold ${MAU[g.tone].head}`}>
            <span aria-hidden="true" className={`size-2.5 rounded-full ${MAU[g.tone].dot}`} />
            {g.title}
            <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-semibold text-body">{g.rows.length}</span>
            <span className="text-sm font-normal text-muted">{g.hint}</span>
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-3">
            {g.rows.map((c) => (
              <article key={c.id} className={`flex min-w-0 flex-col gap-3 rounded-2xl border bg-surface p-4 shadow-sm ${MAU[g.tone].card}`}>
                <div className="flex items-start gap-3">
                  <div className={`flex w-[68px] shrink-0 flex-col items-center rounded-xl px-1 py-2 ${MAU[g.tone].time}`}>
                    <strong className="text-lg leading-tight">{gio(c.followUp!.at)}</strong>
                    <span className="text-[0.6875rem]">{dayKey(new Date(c.followUp!.at)) === today ? "Hôm nay" : ngayNgan(c.followUp!.at)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <AnhKhach ten={c.customer.name} anh={c.customer.avatarUrl} className="flex size-8 shrink-0 items-center justify-center rounded-full bg-neutral-soft text-xs font-semibold text-neutral-ink" />
                      <strong className="min-w-0 truncate">{c.customer.name}</strong>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span className="rounded bg-blue-soft px-1.5 py-0.5 font-semibold text-blue-ink">{CHANNEL[c.channel].label}</span>
                      <span>Phụ trách: {c.assignee?.fullName ?? "Chưa có"}</span>
                      {g.tone === "red" && <span className="font-semibold text-alert-ink">{treBaoLau(c.followUp!.at)}</span>}
                    </p>
                  </div>
                </div>
                <p className={`rounded-xl border-l-4 border-line bg-fill px-3 py-2 text-sm ${c.followUp?.note ? "text-ink" : "italic text-muted"}`}>
                  {c.followUp?.note || "Không có ghi chú. Mở hội thoại để xem lại."}
                </p>
                <div className="mt-auto grid grid-cols-3 gap-2">
                  <Link to={`/inbox?c=${c.id}`} className="btn btn-primary btn-sm"><Icon name="chat" size={15} /> Mở</Link>
                  <button type="button" disabled={busy === c.id} className="btn btn-secondary btn-sm" onClick={() => void update(c.id, null)}><Icon name="check" size={15} /> Xong</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReschedule(c)}><Icon name="clock" size={15} /> Dời</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}

      {reschedule && (
        <Dialog title={`Dời hẹn với ${reschedule.customer.name}`} variant="drawer" onClose={() => setReschedule(null)}>
          <div className="flex flex-col gap-2">
            {[
              { label: "Thêm 30 phút", at: new Date(Date.now() + 30 * 60000) },
              { label: "Thêm 2 giờ", at: new Date(Date.now() + 2 * 3600_000) },
              { label: "Sáng mai 09:00", at: nextMorning() },
              { label: "Tuần sau, cùng giờ", at: new Date(new Date(reschedule.followUp!.at).getTime() + 7 * 86400_000) },
            ].map((option) => (
              <button key={option.label} type="button" className="btn btn-secondary justify-between" onClick={() => { void update(reschedule.id, option.at); setReschedule(null); }}>
                <span>{option.label}</span>
                <span className="text-xs text-muted">{gio(option.at.toISOString())} · {ngayNgan(option.at.toISOString())}</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </main>
  );
}
