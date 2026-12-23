import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import { useThemeStore } from '@/store/themeStore';

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const mode = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const isDark = mode === 'dark';

  const label = isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối';

  return (
    <Tooltip title={label}>
      <Button
        type="text"
        onClick={toggleTheme}
        aria-label={label}
        aria-pressed={isDark}
        className={className}
        icon={
          isDark ? (
            <SunOutlined style={{ fontSize: 16, color: '#F59E0B' }} />
          ) : (
            <MoonOutlined style={{ fontSize: 16 }} />
          )
        }
        style={{
          width: 34,
          height: 34,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      />
    </Tooltip>
  );
}
