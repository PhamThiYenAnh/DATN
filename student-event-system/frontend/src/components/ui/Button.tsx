import { ButtonHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

const variantStyles: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-[#F36F21] text-white hover:bg-[#E05A10] active:bg-[#C74D0B] shadow-sm dark:bg-[#F36F21] dark:hover:bg-[#FF7F33]',
  secondary:
    'bg-[#181512] text-white hover:bg-[#2E2924] dark:bg-[#FAF6F3] dark:text-[#181512] dark:hover:bg-white',
  outline:
    'border border-[#E2DAD1] bg-white text-[#3F3832] hover:border-[#F36F21]/50 hover:bg-[#FFF5EE] hover:text-[#E05A10] dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#E4DDD7] dark:hover:border-[#FF944D]/50 dark:hover:bg-[#221F1C]',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500',
};

const sizeStyles: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    />
  );
}
