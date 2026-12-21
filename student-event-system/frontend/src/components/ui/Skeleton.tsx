import { cn } from '@/utils/cn';

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-[#EFEAE4] dark:bg-[#272320]', className)}
    />
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-2xl border border-[#EFEAE4] bg-white shadow-card dark:border-[#2B2623] dark:bg-[#1B1917]',
        className
      )}
    >
      <Skeleton className="aspect-[16/10] w-full rounded-none" />
      <div className="flex flex-1 flex-col space-y-3 p-4">
        <Skeleton className="h-3 w-2/5" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
        <div className="space-y-1.5 pt-1">
          <Skeleton className="h-3 w-3/5" />
          <Skeleton className="h-3 w-1/2" />
        </div>
        <div className="mt-auto space-y-2 pt-3">
          <div className="flex justify-between">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-16" />
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
          <div className="flex justify-center pt-1">
            <Skeleton className="h-9 w-36 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SkeletonCardGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <SkeletonCard key={idx} />
      ))}
    </div>
  );
}

interface SkeletonRowProps {
  variant?: 'card' | 'table';
  columns?: number;
  count?: number;
}

export function SkeletonRow({ variant = 'card', columns = 5, count = 4 }: SkeletonRowProps) {
  if (variant === 'table') {
    return (
      <div
        aria-busy="true"
        className="overflow-hidden rounded-2xl border border-[#EFEAE4] bg-white shadow-card dark:border-[#2B2623] dark:bg-[#1B1917]"
      >
        <div className="border-b border-[#EFEAE4] bg-[#F7F4F0] px-4 py-3 dark:border-[#2B2623] dark:bg-[#211E1B]">
          <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: columns }).map((_, idx) => (
              <Skeleton key={idx} className="h-3 w-20" />
            ))}
          </div>
        </div>
        <div className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
          {Array.from({ length: count }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              className="grid items-center gap-4 px-4 py-3.5"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }).map((_, colIdx) => (
                <div key={colIdx} className="space-y-1.5">
                  <Skeleton className={colIdx === 0 ? 'h-4 w-4/5' : 'h-3.5 w-3/4'} />
                  {colIdx === 0 && <Skeleton className="h-2.5 w-1/2" />}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col gap-4 rounded-2xl border border-[#EFEAE4] bg-white p-5 shadow-card dark:border-[#2B2623] dark:bg-[#1B1917] lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-5 w-3/4 max-w-md" />
            <Skeleton className="h-3.5 w-2/3 max-w-sm" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
