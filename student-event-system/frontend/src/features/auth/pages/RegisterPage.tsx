import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IdcardOutlined,
  LockOutlined,
  MailOutlined,
  UserAddOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Col, Divider, Form, Input, Row, Select, Typography } from 'antd';
import { DnuAuthShell } from '@/features/auth/components/DnuAuthShell';
import { authApi } from '@/features/auth/api';
import { FacultyItem } from '@/features/auth/types';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';

const { Text } = Typography;

interface RegisterFormValues {
  studentCode: string;
  fullName: string;
  facultyId?: string;
  email: string;
  password: string;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [form] = Form.useForm<RegisterFormValues>();

  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    authApi
      .listFaculties()
      .then((list) => {
        if (active) setFaculties(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const facultyOptions = useMemo(
    () =>
      faculties.map((f) => ({
        value: f.id,
        label: `${f.code} — ${f.name}`,
      })),
    [faculties]
  );

  async function handleFinish(values: RegisterFormValues) {
    setError(null);
    setLoading(true);
    try {
      const result = await authApi.register({
        studentCode: values.studentCode.trim(),
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        password: values.password,
        facultyId: values.facultyId || null,
      });
      setAuth(result.accessToken, result.refreshToken, result.user);
      toast.success('Đăng ký tài khoản sinh viên thành công!');
      navigate('/events', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đăng ký tài khoản thất bại.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <DnuAuthShell
      title="Đăng ký Tài khoản Sinh viên"
      subtitle="Khởi tạo hồ sơ sinh viên Đại học Đại Nam với 100 điểm uy tín mặc định."
      showcaseTitle="Đăng ký Hồ sơ Tham gia Sự kiện & Tích lũy Điểm rèn luyện"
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

        <Form<RegisterFormValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          size="large"
          onFinish={(values) => void handleFinish(values)}
        >
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="studentCode"
                label="Mã số sinh viên (MSSV)"
                rules={[{ required: true, message: 'Vui lòng nhập MSSV.' }]}
              >
                <Input
                  type="text"
                  autoComplete="username"
                  disabled={loading}
                  prefix={<IdcardOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                  placeholder="1671020099"
                />
              </Form.Item>
            </Col>

            <Col xs={24} sm={12}>
              <Form.Item
                name="fullName"
                label="Họ và tên"
                rules={[{ required: true, message: 'Vui lòng nhập họ và tên.' }]}
              >
                <Input
                  type="text"
                  autoComplete="name"
                  disabled={loading}
                  prefix={<UserOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                  placeholder="Nguyễn Văn A"
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="facultyId" label="Khoa / Viện đào tạo">
            <Select
              showSearch
              allowClear
              disabled={loading}
              optionFilterProp="label"
              placeholder="Chọn Khoa / Viện đào tạo"
              options={facultyOptions}
            />
          </Form.Item>

          <Form.Item
            name="email"
            label="Email Đại học Đại Nam"
            rules={[
              { required: true, message: 'Vui lòng nhập địa chỉ email.' },
              { type: 'email', message: 'Địa chỉ email không đúng định dạng.' },
            ]}
          >
            <Input
              type="email"
              autoComplete="email"
              disabled={loading}
              prefix={<MailOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
              placeholder="sv99@dainam.edu.vn"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="Mật khẩu"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu.' },
              { min: 8, message: 'Mật khẩu phải có ít nhất 8 ký tự.' },
            ]}
          >
            <Input.Password
              autoComplete="new-password"
              disabled={loading}
              prefix={<LockOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
              placeholder="Tối thiểu 8 ký tự"
            />
          </Form.Item>

          <Form.Item style={{ marginTop: 18, marginBottom: 8 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
              icon={<UserAddOutlined aria-hidden="true" />}
            >
              Tạo tài khoản Sinh viên DNU
            </Button>
          </Form.Item>
        </Form>

        <Divider plain style={{ marginBlock: 14 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Đã có tài khoản?
          </Text>
        </Divider>

        <div className="text-center text-sm">
          <Text type="secondary">Quay lại trang đăng nhập hệ thống? </Text>
          <Link to="/login" className="font-semibold">
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    </DnuAuthShell>
  );
}
