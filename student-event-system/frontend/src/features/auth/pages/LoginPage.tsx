import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LockOutlined, LoginOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Divider, Form, Input, Typography } from 'antd';
import { DnuAuthShell } from '@/features/auth/components/DnuAuthShell';
import { authApi } from '@/features/auth/api';
import { getRoleHomePath, useAuthStore, UserRole } from '@/store/authStore';
import { toast } from '@/store/toastStore';

const { Text } = Typography;

interface LoginFormValues {
  emailOrStudentCode: string;
  password: string;
}

function resolvePostLoginPath(role: UserRole, locationState: unknown): string {
  const fromLoc = (
    locationState as { from?: { pathname?: string; search?: string; hash?: string } } | null
  )?.from;
  const rawFrom = fromLoc?.pathname
    ? `${fromLoc.pathname}${fromLoc.search ?? ''}${fromLoc.hash ?? ''}`
    : undefined;

  const defaultPath = getRoleHomePath(role);
  const isAuthPath =
    !rawFrom ||
    rawFrom === '/' ||
    rawFrom === '/login' ||
    rawFrom === '/register' ||
    rawFrom === '/forgot-password';

  if (isAuthPath) {
    return defaultPath;
  }

  const isRoleCompatible =
    !(rawFrom.startsWith('/admin') && role !== 'Admin') &&
    !(rawFrom.startsWith('/manager') && role !== 'EventManager') &&
    !(rawFrom.startsWith('/scanner') && role !== 'TicketScanner') &&
    !(rawFrom.startsWith('/student') && role !== 'Student');

  return isRoleCompatible ? rawFrom : defaultPath;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [form] = Form.useForm<LoginFormValues>();

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleFinish(values: LoginFormValues) {
    setError(null);
    setLoading(true);

    try {
      const result = await authApi.login({
        emailOrStudentCode: values.emailOrStudentCode.trim(),
        password: values.password,
      });
      setAuth(result.accessToken, result.refreshToken, result.user);
      toast.success(`Chào mừng trở lại, ${result.user.fullName}!`);
      const target = resolvePostLoginPath(result.user.role, location.state);
      navigate(target, { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Thông tin đăng nhập chưa chính xác. Vui lòng thử lại.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <DnuAuthShell
      title="Đăng nhập"
      subtitle="Đăng nhập bằng Email nhà trường, Mã số sinh viên hoặc Mã cán bộ."
    >
      <div className="space-y-4">
        {error ? (
          <Alert
            type="error"
            showIcon
            closable
            message={error}
            onClose={() => setError(null)}
          />
        ) : null}

        <Form<LoginFormValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          size="large"
          onFinish={(values) => void handleFinish(values)}
          autoComplete="on"
        >
          <Form.Item
            name="emailOrStudentCode"
            label="Tài khoản (Email / MSSV / Mã cán bộ)"
            rules={[{ required: true, message: 'Vui lòng nhập tài khoản đăng nhập.' }]}
          >
            <Input
              type="text"
              autoComplete="username"
              disabled={loading}
              prefix={<UserOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
              placeholder="Nhập tên đăng nhập, MSSV hoặc Email DNU"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="Mật khẩu"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu.' }]}
            style={{ marginBottom: 8 }}
          >
            <Input.Password
              autoComplete="current-password"
              disabled={loading}
              prefix={<LockOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
              placeholder="Nhập mật khẩu"
            />
          </Form.Item>

          <div className="mb-5 flex justify-end">
            <Link to="/forgot-password" className="text-xs font-medium">
              Quên mật khẩu?
            </Link>
          </div>

          <Form.Item style={{ marginBottom: 8 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
              icon={<LoginOutlined aria-hidden="true" />}
            >
              Đăng nhập
            </Button>
          </Form.Item>
        </Form>

        <Divider plain style={{ marginBlock: 16 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Sinh viên mới?
          </Text>
        </Divider>

        <div className="text-center text-sm">
          <Text type="secondary">Chưa có tài khoản sinh viên DNU? </Text>
          <Link to="/register" className="font-semibold">
            Đăng ký tài khoản
          </Link>
        </div>
      </div>
    </DnuAuthShell>
  );
}
