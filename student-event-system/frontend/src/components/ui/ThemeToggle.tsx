import { Moon, Sun } from 'lucide-react';
import { useThemeStore } from '@/store/themeStore';
import { cn } from '@/utils/cn';

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, toggleTheme } = useThemeStore();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
      aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
      className={cn(
        'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EFEAE4] bg-[#FAF7F4] text-[#5C534D] transition-colors hover:border-[#F36F21]/40 hover:bg-[#FDEEE3] hover:text-[#E05A10] dark:border-[#2B2623] dark:bg-[#211E1B] dark:text-[#FF944D] dark:hover:border-[#FF944D]/40 dark:hover:bg-[#2A2420]',
        className
      )}
    >
      {isDark ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
