export function Spinner({ label = 'Đang tải...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#7A7068] dark:text-[#9C9289]">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#F36F21] border-t-transparent" />
      <span>{label}</span>
    </div>
  );
}
