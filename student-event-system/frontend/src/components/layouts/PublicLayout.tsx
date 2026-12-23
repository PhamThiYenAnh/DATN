import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  LoginOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Button, Layout, Space, Typography, theme } from 'antd';
import { DnuBrandMark } from '@/components/ui/DnuBrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { authApi } from '@/features/auth/api';
import { getRoleDisplayLabel, getRoleHomePath, useAuthStore } from '@/store/authStore';

const { Header, Content, Footer } = Layout;
const { Text } = Typography;

export function PublicLayout() {
  const { token } = theme.useToken();
  const user = useAuthStore((s) => s.user);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const logout = useAuthStore((s) => s.logout);
  const location = useLocation();
  const isVipTicketRoute = location.pathname.startsWith('/vip-ticket/');

  async function handleLogout() {
    try {
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Clear local auth even if token is expired
    } finally {
      logout();
    }
  }

  return (
    <Layout style={{ minHeight: '100dvh', background: token.colorBgLayout }}>
      <Header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          height: 56,
          lineHeight: 'normal',
          paddingInline: 16,
          background: token.colorBgContainer,
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
          <Link to="/" className="flex min-w-0 items-center gap-2.5 no-underline">
            <DnuBrandMark size="sm" variant="orange" />
            <div className="min-w-0 leading-tight">
              <div
                className="truncate text-sm font-bold tracking-tight"
                style={{ color: token.colorText }}
              >
                DNU <span style={{ color: token.colorPrimary }}>UniEvent</span>
              </div>
              <div
                className="truncate text-[11px]"
                style={{ color: token.colorTextSecondary }}
              >
                {isVipTicketRoute
                  ? 'Trường Đại học Đại Nam · Thiệp mời Đại biểu VIP'
                  : 'Trường Đại học Đại Nam · Xác thực Chứng nhận'}
              </div>
            </div>
          </Link>

          <Space size={8} align="center">
            <ThemeToggle />

            {user ? (
              <>
                <Link to={getRoleHomePath(user.role)}>
                  <Button
                    type="default"
                    size="middle"
                    icon={
                      user.role === 'Student' ? (
                        <UserOutlined />
                      ) : (
                        <SafetyCertificateOutlined />
                      )
                    }
                  >
                    <span className="hidden sm:inline">
                      {user.role === 'Student' ? user.fullName : getRoleDisplayLabel(user.role)}
                    </span>
                  </Button>
                </Link>
                <Button
                  type="text"
                  danger
                  size="middle"
                  icon={<LogoutOutlined />}
                  onClick={() => void handleLogout()}
                >
                  <span className="hidden sm:inline">Đăng xuất</span>
                </Button>
              </>
            ) : (
              <Link to="/login">
                <Button type="primary" size="middle" icon={<LoginOutlined />}>
                  Cổng đăng nhập
                </Button>
              </Link>
            )}
          </Space>
        </div>
      </Header>

      <Content className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </Content>

      <Footer
        style={{
          textAlign: 'center',
          padding: '16px 24px',
          background: token.colorBgContainer,
          borderTop: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Text type="secondary" style={{ fontSize: 12 }}>
          © 2026 DNU UniEvent · Trường Đại học Đại Nam
        </Text>
      </Footer>
    </Layout>
  );
}
