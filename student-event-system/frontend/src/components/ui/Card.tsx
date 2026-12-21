import { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#EFEAE4] bg-white p-5 shadow-card transition-colors dark:border-[#2B2623] dark:bg-[#1B1917]',
        className
      )}
    >
      {children}
    </div>
  );
}
