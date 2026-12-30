/** Nút quay lại của app Mobile (components/ui/BackButton.tsx): tròn 48, mũi tên đỏ trên nền trắng. */
export function NutLui({ back, dark }: { back: () => void; dark: boolean }) {
  return (
    <button type="button" aria-label="Quay lại" onClick={back} className={`grid size-12 shrink-0 place-items-center rounded-full border shadow-sm ${dark ? 'border-[#64748B] bg-[#334155] text-white' : 'border-[#F1C5CA] bg-white text-[#D0021B]'}`}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12H4M11 5l-7 7 7 7" /></svg>
    </button>
  );
}
