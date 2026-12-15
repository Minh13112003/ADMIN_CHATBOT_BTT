import { TourFileLibrary } from '@/components/TourFileLibrary';

export default function TourFileLibraryPage() {
  return (
    <main className="mx-auto w-full min-w-0 max-w-5xl p-4 md:p-6">
      <p className="mb-4 text-sm text-muted">Lưu ảnh, PDF và video theo thư mục để tìm và gửi lại trong Hội thoại.</p>
      <TourFileLibrary />
    </main>
  );
}
