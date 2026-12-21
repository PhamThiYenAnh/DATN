import { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface BadgeProps {
  children: ReactNode;
  tone?: 'neutral' | 'brand' | 'success' | 'warning' | 'danger';
  className?: string;
}

const toneStyles: Record<NonNullable<BadgeProps['tone']>, string> = {
  neutral:
    'bg-[#F3EFEA] text-[#5C534D] dark:bg-[#272320] dark:text-[#C7BEB6]',
  brand:
    'bg-[#FDEEE3] text-[#D8530A] ring-1 ring-inset ring-[#FAD4B8]/80 dark:bg-[#F36F21]/18 dark:text-[#FF944D] dark:ring-[#F36F21]/30',
  success:
    'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/18 dark:text-emerald-300',
  warning:
    'bg-amber-50 text-amber-800 dark:bg-amber-500/18 dark:text-amber-300',
  danger:
    'bg-rose-50 text-rose-700 dark:bg-rose-500/18 dark:text-rose-300',
};

export function Badge({ children, tone = 'neutral', className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
        toneStyles[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
