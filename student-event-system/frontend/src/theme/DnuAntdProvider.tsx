import { ReactNode, useEffect, useMemo } from 'react';
import { StyleProvider } from '@ant-design/cssinjs';
import { App as AntdApp, ConfigProvider, theme as antdTheme } from 'antd';
import type { ThemeConfig } from 'antd';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import { useThemeStore } from '@/store/themeStore';
import { registerAntdMessageApi } from '@/store/toastStore';

dayjs.locale('vi');

const DNU_FONT_FAMILY =
  "'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

function AntdFeedbackBridge() {
  const { message } = AntdApp.useApp();

  useEffect(() => {
    registerAntdMessageApi(message);
    return () => {
      registerAntdMessageApi(null);
    };
  }, [message]);

  return null;
}

function buildDnuThemeConfig(isDark: boolean): ThemeConfig {
  return {
    algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: '#F36F21',
      colorLink: isDark ? '#FF853D' : '#E05A10',
      colorLinkHover: '#F36F21',
      colorLinkActive: '#D8530A',
      colorInfo: '#0284C7',
      colorSuccess: '#16A34A',
      colorWarning: '#D97706',
      colorError: '#DC2626',

      fontFamily: DNU_FONT_FAMILY,
      fontSize: 14,
      borderRadius: 8,
      borderRadiusLG: 10,
      borderRadiusSM: 6,
      controlHeight: 36,
      controlHeightLG: 42,
      wireframe: false,

      colorBgLayout: isDark ? '#0F1115' : '#F4F6F9',
      colorBgContainer: isDark ? '#161920' : '#FFFFFF',
      colorBgElevated: isDark ? '#1E222B' : '#FFFFFF',
      colorBorder: isDark ? '#282D37' : '#E5E7EB',
      colorBorderSecondary: isDark ? '#232833' : '#EAEEF4',
      colorText: isDark ? '#F3F4F6' : '#111827',
      colorTextSecondary: isDark ? '#9CA3AF' : '#4B5563',
      colorTextTertiary: isDark ? '#6B7280' : '#6B7280',
    },
    components: {
      Layout: {
        bodyBg: isDark ? '#0F1115' : '#F4F6F9',
        headerBg: isDark ? '#161920' : '#FFFFFF',
        headerHeight: 56,
        headerPadding: '0 20px',
        siderBg: isDark ? '#0B0E14' : '#111827',
        triggerBg: isDark ? '#0B0E14' : '#111827',
        triggerColor: '#9CA3AF',
        footerBg: 'transparent',
        footerPadding: '16px 24px',
      },
      Table: {
        headerBg: isDark ? '#1C2029' : '#F8FAFC',
        headerColor: isDark ? '#F3F4F6' : '#111827',
        headerSplitColor: isDark ? '#282D37' : '#E5E7EB',
        borderColor: isDark ? '#282D37' : '#EAEEF4',
        rowHoverBg: isDark ? '#1E222B' : '#F8FAFC',
        headerBorderRadius: 8,
        cellFontSize: 13.5,
      },
      Card: {
        paddingLG: 20,
        borderRadiusLG: 10,
        headerFontSize: 15,
        headerHeight: 48,
        boxShadowTertiary: isDark
          ? '0 1px 2px rgba(0, 0, 0, 0.34)'
          : '0 1px 2px rgba(15, 23, 42, 0.04)',
      },
      Menu: {
        itemBg: 'transparent',
        subMenuItemBg: 'transparent',
        itemColor: isDark ? '#D1D5DB' : '#374151',
        itemHoverBg: isDark ? '#1E222B' : '#F8FAFC',
        itemHoverColor: isDark ? '#F3F4F6' : '#111827',
        itemSelectedBg: isDark ? 'rgba(243, 111, 33, 0.18)' : '#FFF4EC',
        itemSelectedColor: isDark ? '#FF853D' : '#D8530A',
        darkItemBg: 'transparent',
        darkSubMenuItemBg: 'transparent',
        darkItemColor: '#CBD5E1',
        darkItemHoverColor: '#FFFFFF',
        darkItemHoverBg: 'rgba(255, 255, 255, 0.06)',
        darkItemSelectedBg: 'rgba(243, 111, 33, 0.18)',
        darkItemSelectedColor: '#FF853D',
        darkGroupTitleColor: '#6B7280',
        itemBorderRadius: 8,
        itemHeight: 42,
        itemMarginInline: 12,
        itemMarginBlock: 4,
        iconSize: 17,
        iconMarginInlineEnd: 12,
        groupTitleColor: '#6B7280',
        activeBarWidth: 0,
        activeBarBorderWidth: 0,
      },
      Button: {
        fontWeight: 600,
        primaryShadow: 'none',
        defaultShadow: 'none',
        dangerShadow: 'none',
      },
      Breadcrumb: {
        fontSize: 13,
        itemColor: isDark ? '#9CA3AF' : '#6B7280',
        lastItemColor: isDark ? '#F3F4F6' : '#111827',
        linkColor: isDark ? '#9CA3AF' : '#4B5563',
        linkHoverColor: '#F36F21',
        separatorColor: isDark ? '#4B5563' : '#9CA3AF',
      },
      Input: {
        activeShadow: '0 0 0 2px rgba(243, 111, 33, 0.14)',
      },
      Select: {
        optionSelectedBg: isDark ? 'rgba(243, 111, 33, 0.18)' : '#FFF4EC',
      },
      Tag: {
        borderRadiusSM: 6,
      },
    },
  };
}

interface DnuAntdProviderProps {
  children: ReactNode;
}

export function DnuAntdProvider({ children }: DnuAntdProviderProps) {
  const mode = useThemeStore((s) => s.theme);
  const isDark = mode === 'dark';

  const themeConfig = useMemo(() => buildDnuThemeConfig(isDark), [isDark]);

  return (
    <StyleProvider layer>
      <ConfigProvider locale={viVN} theme={themeConfig}>
        <AntdApp message={{ maxCount: 4, top: 68 }} notification={{ placement: 'topRight' }}>
          <AntdFeedbackBridge />
          {children}
        </AntdApp>
      </ConfigProvider>
    </StyleProvider>
  );
}
