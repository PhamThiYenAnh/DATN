import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeftOutlined,
  KeyOutlined,
  LockOutlined,
  MailOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
} from '@ant-design/icons';
import { Alert, Button, Divider, Form, Input, Space, Steps, Typography } from 'antd';
import { DnuAuthShell } from '@/features/auth/components/DnuAuthShell';
import { authApi } from '@/features/auth/api';
import { toast } from '@/store/toastStore';

const { Text } = Typography;

interface RequestOtpValues {
  email: string;
}

interface ResetPasswordValues {
  resetCode: string;
  newPassword: string;
  confirmPassword: string;
}

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [otpForm] = Form.useForm<RequestOtpValues>();
  const [resetForm] = Form.useForm<ResetPasswordValues>();

  const [step, setStep] = useState<0 | 1>(0);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSendOtp(values: RequestOtpValues) {
    setError(null);
    setLoading(true);
    const trimmedEmail = values.email.trim();
    try {
      const msg = await authApi.forgotPassword({ email: trimmedEmail });
      setEmail(trimmedEmail);
      toast.success(msg || 'Đã gửi mã xác nhận khôi phục mật khẩu tới email của bạn.');
      setStep(1);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi mã xác nhận.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(values: ResetPasswordValues) {
    setError(null);
    setLoading(true);
    try {
      const msg = await authApi.resetPassword({
        email,
        resetCode: values.resetCode.trim(),
        newPassword: values.newPassword,
      });
      toast.success(msg || 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.');
      navigate('/login', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đặt lại mật khẩu thất bại.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <DnuAuthShell
      title={step === 0 ? 'Khôi phục Mật khẩu' : 'Đặt lại Mật khẩu Mới'}
      subtitle={
        step === 0
          ? 'Nhập Email tài khoản DNU để nhận mã xác thực OTP (hiệu lực 15 phút).'
          : `Nhập mã OTP 6 chữ số đã gửi tới ${email} cùng mật khẩu mới.`
      }
      showcaseTitle="Bảo vệ Tài khoản & Lịch sử Điểm rèn luyện An toàn"
    >
      <div className="space-y-5">
        <Steps
          size="small"
          current={step}
          items={[
            { title: 'Nhận mã OTP' },
            { title: 'Đặt mật khẩu mới' },
          ]}
        />

        {error ? (
          <Alert
            type="error"
            showIcon
            closable
            message={error}
            onClose={() => setError(null)}
          />
        ) : null}

        {step === 0 ? (
          <Form<RequestOtpValues>
            form={otpForm}
            layout="vertical"
            requiredMark={false}
            size="large"
            initialValues={{ email }}
            onFinish={(values) => void handleSendOtp(values)}
          >
            <Form.Item
              name="email"
              label="Email tài khoản DNU"
              rules={[
                { required: true, message: 'Vui lòng nhập email tài khoản.' },
                { type: 'email', message: 'Địa chỉ email không đúng định dạng.' },
              ]}
            >
              <Input
                type="email"
                autoComplete="email"
                disabled={loading}
                prefix={<MailOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                placeholder="sv01@dainam.edu.vn"
              />
            </Form.Item>

            <Form.Item style={{ marginBottom: 8 }}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={loading}
                icon={<SendOutlined aria-hidden="true" />}
              >
                Gửi mã xác nhận OTP
              </Button>
            </Form.Item>
          </Form>
        ) : (
          <Form<ResetPasswordValues>
            form={resetForm}
            layout="vertical"
            requiredMark={false}
            size="large"
            onFinish={(values) => void handleResetPassword(values)}
          >
            <Form.Item
              name="resetCode"
              label="Mã OTP 6 chữ số"
              rules={[{ required: true, message: 'Vui lòng nhập mã OTP đã nhận qua email.' }]}
            >
              <Input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                disabled={loading}
                prefix={<KeyOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                placeholder="VD: 123456"
                style={{ fontFamily: 'monospace', letterSpacing: '0.12em' }}
              />
            </Form.Item>

            <Form.Item
              name="newPassword"
              label="Mật khẩu mới"
              rules={[
                { required: true, message: 'Vui lòng nhập mật khẩu mới.' },
                { min: 8, message: 'Mật khẩu mới phải có ít nhất 8 ký tự.' },
              ]}
            >
              <Input.Password
                autoComplete="new-password"
                disabled={loading}
                prefix={<LockOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                placeholder="Tối thiểu 8 ký tự"
              />
            </Form.Item>

            <Form.Item
              name="confirmPassword"
              label="Xác nhận mật khẩu mới"
              dependencies={['newPassword']}
              rules={[
                { required: true, message: 'Vui lòng xác nhận mật khẩu mới.' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('newPassword') === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error('Mật khẩu xác nhận không trùng khớp.'));
                  },
                }),
              ]}
            >
              <Input.Password
                autoComplete="new-password"
                disabled={loading}
                prefix={<LockOutlined aria-hidden="true" style={{ opacity: 0.45 }} />}
                placeholder="Nhập lại mật khẩu mới"
              />
            </Form.Item>

            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={loading}
                icon={<SafetyCertificateOutlined aria-hidden="true" />}
              >
                Xác nhận đặt lại mật khẩu
              </Button>
              <Button
                block
                size="large"
                disabled={loading}
                onClick={() => {
                  setStep(0);
                  setError(null);
                }}
              >
                Gửi lại mã cho email khác
              </Button>
            </Space>
          </Form>
        )}

        <Divider style={{ marginBlock: 12 }} />

        <div className="text-center text-sm">
          <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold">
            <ArrowLeftOutlined aria-hidden="true" />
            <span>Quay lại trang đăng nhập</span>
          </Link>
        </div>

        <Text type="secondary" style={{ display: 'block', textAlign: 'center', fontSize: 12 }}>
          Cần hỗ trợ khẩn cấp? Liên hệ Phòng CTSV — Trường Đại học Đại Nam.
        </Text>
      </div>
    </DnuAuthShell>
  );
}
