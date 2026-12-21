import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import useSWR from 'swr';
import { Dialog, UnderlineTabs } from '@/components/ui';
import BaiVietZalo from '@/components/BaiVietZalo';
import { fetcher } from '@/lib/api';
import { CHANNEL } from '@/lib/labels';
import type { Channel } from '@/lib/types';

type LanGui = { id: string; createdByName: string; text: string; imageName: string | null; status: 'RUNNING' | 'DONE'; total: number; sent: number; failed: number; createdAt: string; finishedAt: string | null; interested: number; interestRate: number | null };
type ChiTiet = LanGui & { interestDays: number; recipients: { id: string; conversationId: string; customerName: string; channel: Channel; status: 'PENDING' | 'SENT' | 'FAILED'; error: string | null; sentAt: string | null; repliedAt: string | null; replyText: string | null }[] };
type Tab = 'bai-viet' | 'tam-thoi' | 'lich-su';
const luc = (iso: string) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

/**
 * Nội dung & Quảng cáo (làm lại 2026-12-08, chủ dự án duyệt bản thử): không còn soạn quảng cáo và mẫu đã lưu, chỉ gửi bài viết Zalo
 * đã đăng cho khách. 3 tab: Bài viết Zalo (bài đã duyệt, gửi từng bài hoặc gửi đồng loạt), Tạm thời (bài chờ duyệt, chỉ xem), Lịch sử gửi.
 */
export default function BroadcastPage() {
  const [params, setParams] = useSearchParams();
  const p = params.get('tab');
  const tab: Tab = p === 'tam-thoi' || p === 'lich-su' ? p : 'bai-viet';
  const { data: lichSu, error: loiLichSu } = useSWR<LanGui[]>('/broadcasts', fetcher, {
    refreshInterval: (d) => (d?.some((b) => b.status === 'RUNNING') ? 3000 : 0),
  });
  const doiTab = (t: Tab) => setParams(t === 'bai-viet' ? {} : { tab: t }, { replace: true });

  return (
    <main className="flex w-full min-w-0 flex-col">
      <header className="px-6 pt-6 max-sm:px-4 max-sm:pt-4">
        <h1 className="text-2xl font-semibold">Nội dung &amp; Quảng cáo</h1>
        <p className="mt-1 text-sm text-muted">Gửi bài viết đã đăng trên Zalo OA cho khách: xem bài rồi kéo xuống cuối để gửi, hoặc bấm "Gửi đồng loạt" để chọn nhiều bài. Trong hội thoại: menu ⋯ → "Tìm bài viết Zalo".</p>
      </header>
      <div className="mt-4">
        <UnderlineTabs<Tab>
          label="Nội dung & Quảng cáo"
          value={tab}
          onChange={doiTab}
          items={[
            { key: 'bai-viet', label: 'Bài viết Zalo' },
            { key: 'tam-thoi', label: 'Tạm thời' },
            { key: 'lich-su', label: 'Lịch sử gửi' },
          ]}
        />
      </div>
      {tab === 'bai-viet' && <BaiVietZalo key="chinh-thuc" loc="chinh-thuc" />}
      {tab === 'tam-thoi' && <BaiVietZalo key="tam-thoi" loc="tam-thoi" />}
      {tab === 'lich-su' && <LichSu lichSu={lichSu} loi={loiLichSu} />}
    </main>
  );
}

function LichSu({ lichSu, loi }: { lichSu?: LanGui[]; loi?: unknown }) {
  const [trangThai, setTrangThai] = useState('ALL');
  const [xem, setXem] = useState<string | null>(null);
  const danhSach = lichSu?.filter((b) => trangThai === 'ALL' || b.status === trangThai);
  return (
    <div className="flex flex-col gap-4 px-6 py-5 max-sm:px-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([
          ['Lần gửi gần đây', lichSu?.length],
          ['Tin gửi thành công', lichSu?.reduce((n, b) => n + b.sent, 0)],
          ['Tin gửi lỗi', lichSu?.reduce((n, b) => n + b.failed, 0)],
          ['Khách quan tâm', lichSu?.reduce((n, b) => n + b.interested, 0)],
        ] as const).map(([ten, so]) => (
          <div key={ten} className="rounded-lg border border-line bg-surface px-5 py-4">
            <p className="text-sm text-muted">{ten}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{so?.toLocaleString('vi-VN') ?? '—'}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Khách quan tâm: khách nhắn lại trong 3 ngày sau khi nhận quảng cáo. Zalo và Facebook không báo khách đã đọc hay bấm vào tin, nên đây là cách đo chắc chắn nhất.</p>
      <section aria-label="Lần gửi gần đây" className="min-w-0 rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
          {([['ALL', 'Tất cả'], ['RUNNING', 'Đang gửi'], ['DONE', 'Hoàn tất']] as const).map(([id, ten]) => (
            <button key={id} type="button" aria-pressed={trangThai === id} onClick={() => setTrangThai(id)} className="chip">
              {ten}
            </button>
          ))}
        </div>
        {!!loi && <p role="alert" className="p-4 text-brand-text">Không tải được lịch sử gửi.</p>}
        {!loi && !lichSu && <p role="status" className="p-6 text-center text-sm text-muted">Đang tải...</p>}
        {danhSach?.length === 0 && <p className="p-8 text-center text-sm text-muted">Chưa có lần gửi nào trong danh sách này.</p>}
        {!!danhSach?.length && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-4 py-2.5 font-medium">Thời gian</th>
                  <th className="px-4 py-2.5 font-medium">Người gửi</th>
                  <th className="px-4 py-2.5 font-medium">Nội dung</th>
                  <th className="px-4 py-2.5 text-right font-medium">Số khách</th>
                  <th className="px-4 py-2.5 font-medium">Kết quả</th>
                  <th className="px-4 py-2.5 text-right font-medium">Khách quan tâm</th>
                  <th className="px-4 py-2.5"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {danhSach.map((b) => (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-muted">{luc(b.createdAt)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">{b.createdByName}</td>
                    <td className="max-w-[22rem] px-4 py-2.5"><span className="line-clamp-1 break-all">{b.imageName ? '[Ảnh] ' : ''}{b.text}</span></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{b.total}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {b.status === 'RUNNING' ? (
                        <span className="text-muted">Đang gửi {b.sent + b.failed}/{b.total}</span>
                      ) : (
                        <>
                          <span className="text-green-ink">{b.sent} thành công</span>
                          {b.failed > 0 && <span className="text-brand-text"> · {b.failed} lỗi</span>}
                        </>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                      {b.sent ? (
                        <>
                          <strong className="font-semibold">{b.interested}</strong>
                          <span className="text-muted"> khách{b.interestRate != null ? ` · ${b.interestRate}%` : ''}</span>
                        </>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-1.5 text-right">
                      <button type="button" onClick={() => setXem(b.id)} className="btn btn-ghost btn-sm">Xem chi tiết</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {xem && <ChiTietDialog id={xem} onClose={() => setXem(null)} />}
    </div>
  );
}

function ChiTietDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error } = useSWR<ChiTiet>(`/broadcasts/${id}`, fetcher, { refreshInterval: (d) => (d?.status === 'RUNNING' ? 3000 : 0) });
  return (
    <Dialog title="Chi tiết lần gửi" onClose={onClose}>
      {!data && !error && <p role="status" className="text-sm text-muted">Đang tải...</p>}
      {error && <p role="alert" className="text-sm text-brand-text">Không tải được chi tiết.</p>}
      {data && (
        <div className="flex flex-col gap-3">
          <p className="whitespace-pre-line break-words rounded-lg bg-page p-3 text-sm">{data.text}</p>
          <p className="text-sm text-muted">
            {data.createdByName} · {luc(data.createdAt)} · <span className="text-green-ink">{data.sent} thành công</span>
            {data.failed > 0 && <span className="text-brand-text"> · {data.failed} lỗi</span>}
            {data.status === 'RUNNING' && ' · đang gửi'}
          </p>
          {data.sent > 0 && (
            <p className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <strong>{data.interested}</strong> khách quan tâm{data.interestRate != null ? ` (${data.interestRate}%)` : ''}
              <span className="text-muted">: nhắn lại trong {data.interestDays} ngày sau khi nhận.</span>
            </p>
          )}
          <ul className="max-h-[50vh] divide-y divide-line-soft overflow-y-auto rounded-lg border border-line">
            {data.recipients.map((r) => (
              <li key={r.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <Link to={`/inbox?c=${r.conversationId}`} className="font-medium hover:underline">{r.customerName}</Link>
                  {r.error && <span className="block text-xs text-brand-text">{r.error}</span>}
                  {r.repliedAt && (
                    <span className="block text-xs text-green-ink">
                      Nhắn lại {luc(r.repliedAt)}{r.replyText ? `: "${r.replyText}"` : ''}
                    </span>
                  )}
                </span>
                <span className={`shrink-0 rounded-md px-1.5 py-px text-[0.6875rem] font-semibold ${CHANNEL[r.channel].className}`}>{CHANNEL[r.channel].short}</span>
                <span className={`w-20 shrink-0 text-right text-xs ${r.repliedAt ? 'font-medium text-green-ink' : r.status === 'SENT' ? 'text-green-ink' : r.status === 'FAILED' ? 'text-brand-text' : 'text-muted'}`}>
                  {r.repliedAt ? 'Quan tâm' : r.status === 'SENT' ? 'Đã gửi' : r.status === 'FAILED' ? 'Lỗi' : 'Đang chờ'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
