import { cn } from '@/utils/cn';

interface DnuBrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'orange' | 'white';
  className?: string;
}

const PETAL_ANGLES = Array.from({ length: 16 }, (_, idx) => idx * 22.5);

/**
 * Vector DNU Sunflower / Dong Son Heritage Emblem
 */
export function DnuBrandMark({
  size = 'md',
  variant = 'orange',
  className,
}: DnuBrandMarkProps) {
  const boxSize =
    size === 'sm' ? 'h-9 w-9 rounded-xl' : size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-10 w-10 rounded-xl';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center shadow-sm',
        variant === 'orange'
          ? 'bg-[#F36F21] text-white shadow-[0_6px_16px_-4px_rgba(243,111,33,0.5)]'
          : 'bg-white text-[#F36F21] shadow-md ring-1 ring-white/40',
        boxSize,
        className
      )}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-8 w-8' : 'h-7 w-7'}
      >
        <g transform="translate(24 24)">
          {PETAL_ANGLES.map((angle) => (
            <path
              key={angle}
              d="M0 -18.5 C2.2 -14.2 2.2 -10.4 0 -8.4 C-2.2 -10.4 -2.2 -14.2 0 -18.5 Z"
              fill="currentColor"
              fillOpacity={angle % 45 === 0 ? 1 : 0.72}
              transform={`rotate(${angle})`}
            />
          ))}
          <circle r="7.2" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" />
          <circle r="3.4" fill="currentColor" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Architectural 16-petal Sunflower / Dong Son geometric line-art watermark
 */
export function DnuSunflowerWatermark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('pointer-events-none select-none', className)}
    >
      <g transform="translate(180 180)" stroke="currentColor">
        <circle r="168" strokeWidth="1" strokeDasharray="4 6" strokeOpacity="0.45" />
        <circle r="142" strokeWidth="1.2" strokeOpacity="0.55" />
        <circle r="110" strokeWidth="1" strokeOpacity="0.4" />
        <circle r="54" strokeWidth="1.2" strokeOpacity="0.6" />
        {PETAL_ANGLES.map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path
              d="M0 -138 C11 -110 11 -78 0 -58 C-11 -78 -11 -110 0 -138 Z"
              strokeWidth="1.2"
              strokeOpacity={angle % 45 === 0 ? 0.75 : 0.45}
            />
            <line
              x1="0"
              y1="-142"
              x2="0"
              y2="-168"
              strokeWidth="1"
              strokeOpacity="0.4"
            />
          </g>
        ))}
        <circle r="22" strokeWidth="1.4" strokeOpacity="0.7" />
      </g>
    </svg>
  );
}
