import { useSearchParams } from 'react-router';
import { Segmented } from '@/components/ui';
import ActivityLogPage from './ActivityLogPage';
import TrashPage from './TrashPage';

type Tab = 'activity' | 'trash';

/** Gộp 2 mục cuối của menu Quản trị: Nhật ký thao tác và Khôi phục, để thanh bên còn chỗ cho linh vật. */
export default function NhatKyKhoiPhucPage() {
  const [sp, setSp] = useSearchParams();
  const tab: Tab = sp.get('tab') === 'trash' ? 'trash' : 'activity';
  return (
    <>
      <div className="mx-auto w-full max-w-6xl px-6 pt-5 max-md:px-4">
        <Segmented<Tab>
          label="Chọn mục"
          value={tab}
          onChange={(v) => setSp(v === 'trash' ? { tab: 'trash' } : {}, { replace: true })}
          items={[
            { key: 'activity', label: 'Nhật ký thao tác' },
            { key: 'trash', label: 'Khôi phục' },
          ]}
        />
      </div>
      {tab === 'trash' ? <TrashPage /> : <ActivityLogPage />}
    </>
  );
}
