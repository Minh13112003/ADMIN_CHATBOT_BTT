import { useState } from 'react';
import { Link } from 'react-router';
import useSWR from 'swr';
import { Icon, IconTile, type IconName } from '@/components/icons';
import { Dialog } from '@/components/ui';
import { fetcher } from '@/lib/api';
import type { Me } from '@/lib/types';

type Feature = { name: string; description: string; icon: IconName; href?: string };

const groups: { name: string; description: string; tone: 'blue' | 'brand' | 'green'; icon: IconName; features: Feature[] }[] = [
  {
    name: 'Facebook', description: 'Trang và quảng cáo', tone: 'blue', icon: 'chat',
    features: [
      { name: 'Bài viết & bình luận', description: 'Xem bài đã đăng và quản lý bình luận.', icon: 'chat', href: '/facebook' },
      { name: 'Soạn bài Facebook', description: 'Chuẩn bị nội dung đăng lên Trang.', icon: 'receipt' },
      { name: 'Quảng cáo Facebook', description: 'Xem chiến dịch và kết quả quảng cáo.', icon: 'trend' },
    ],
  },
  {
    name: 'Dùng chung', description: 'Tiện ích cho cả hai kênh', tone: 'brand', icon: 'users',
    features: [
      { name: 'Kho tài liệu tour', description: 'Tìm và gửi lại PDF, ảnh hoặc video đã lưu.', icon: 'receipt', href: '/features/tour-library' },
      { name: 'Thư viện trả lời', description: 'Quản lý mẫu câu để chèn nhanh vào hội thoại.', icon: 'bolt', href: '/templates' },
    ],
  },
  {
    name: 'Zalo OA', description: 'Bài viết và truyền thông OA', tone: 'green', icon: 'chat',
    features: [
      { name: 'Nội dung & Quảng cáo', description: 'Soạn bài, xem số liệu và gửi bài viết Zalo cho khách.', icon: 'receipt', href: '/broadcast' },
    ],
  },
];

const normalizeSearch = (value: string) =>
  value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();

export default function FeaturesPage() {
  const { data: me } = useSWR<Me>('/auth/me', fetcher);
  const [query, setQuery] = useState('');
  const [proposal, setProposal] = useState<Feature | null>(null);
  const search = normalizeSearch(query);
  const visible = groups.map((group) => ({
    ...group,
    features: group.features.filter(({ href, name, description }) =>
      (me?.role !== 'DIGITAL' || href === '/features/tour-library') &&
      normalizeSearch([group.name, name, description].join(' ')).includes(search)),
  })).filter((group) => group.features.length);

  return (
    <main className="mx-auto flex w-full min-w-0 max-w-[1440px] flex-col gap-6 px-8 py-6 max-[1199px]:px-6 max-md:gap-5 max-md:px-4 max-md:py-5">
      <p className="text-sm text-muted">Soạn nội dung, quản lý kênh và tìm tài liệu dùng cho tư vấn.</p>
      <label className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-sm focus-within:outline-2 focus-within:outline-brand sm:max-w-lg">
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-muted">
          <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" />
        </svg>
        <span className="sr-only">Tìm tính năng</span>
        <input type="search" className="w-full min-w-0 border-0 bg-transparent text-sm shadow-none"
          placeholder="Tìm tính năng..." value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>

      {!visible.length && <p role="status" className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">Không tìm thấy tính năng phù hợp.</p>}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {visible.map((group) => (
          <section key={group.name} className="min-w-0 rounded-2xl border border-line bg-fill p-4">
            <header className="mb-4 flex items-center gap-3">
              <IconTile name={group.icon} tone={group.tone} />
              <div>
                <h2 className="font-bold text-ink">{group.name}</h2>
                <p className="mt-0.5 text-xs text-muted">{group.description}</p>
              </div>
            </header>
            <ul className="space-y-2">
              {group.features.map((feature) => {
                const cardClass = 'flex min-h-20 w-full items-start gap-3 rounded-xl border border-line bg-surface p-3 text-left hover:border-brand';
                const content = <>
                  <IconTile name={feature.icon} tone={group.tone} />
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm text-ink">{feature.name}</strong>
                    <span className="mt-1 block text-xs leading-relaxed text-muted">{feature.description}</span>
                    {!feature.href && <span className="mt-2 inline-block rounded-md bg-amber-soft px-2 py-1 text-xs text-amber-ink">Đề xuất</span>}
                  </span>
                  <Icon name="open" size={15} className="mt-1 shrink-0 text-muted" />
                </>;
                return (
                  <li key={feature.name}>
                    {feature.href
                      ? <Link to={feature.href} className={cardClass}>{content}</Link>
                      : <button type="button" className={cardClass} onClick={() => setProposal(feature)}>{content}</button>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {proposal && <Dialog title={proposal.name} onClose={() => setProposal(null)}>
        <p className="text-sm text-muted">{proposal.description} Tính năng này đang ở giai đoạn đề xuất.</p>
      </Dialog>}
    </main>
  );
}
