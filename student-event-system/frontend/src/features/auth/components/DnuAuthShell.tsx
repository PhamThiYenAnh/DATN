import { ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  EnvironmentOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { Input, Modal, Space, Typography, theme } from 'antd';
import { DnuBrandMark } from '@/components/ui/DnuBrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const { Title, Text } = Typography;

interface DnuAuthShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  showcaseTitle?: string;
}

export function DnuAuthShell({
  title,
  subtitle,
  children,
  showcaseTitle = 'Hệ thống Quản lý Sự kiện & Điểm rèn luyện Sinh viên',
}: DnuAuthShellProps) {
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [certCode, setCertCode] = useState('');

  function handleVerifySearch(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;
    setVerifyModalOpen(false);
    setCertCode('');
    navigate(`/verify/${encodeURIComponent(trimmed)}`);
  }

  return (
    <div
      className="min-h-dvh w-full lg:grid lg:grid-cols-[45%_55%]"
      style={{ background: token.colorBgContainer, color: token.colorText }}
    >
      {/* LEFT 45%: Official DNU Campus Visual Panel */}
      <section className="relative flex min-h-[240px] flex-col justify-between overflow-hidden bg-[#111827] px-6 py-7 text-white sm:px-9 sm:py-8 lg:min-h-dvh lg:px-10 lg:py-10">
        <img
          src="/assets/dnu/real/dnu-campus-login-real.jpg"
          alt="Khuôn viên Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội"
          loading="eager"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />

        {/* Disciplined neutral scrim for crisp legibility without decorative blobs */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(15, 23, 42, 0.72) 0%, rgba(15, 23, 42, 0.34) 42%, rgba(15, 23, 42, 0.88) 100%)',
          }}
        />

        {/* Top Official Identity */}
        <div className="relative z-10 flex items-center gap-3">
          <DnuBrandMark size="md" variant="orange" />
          <div className="min-w-0 leading-tight">
            <div className="text-[11px] font-semibold tracking-[0.08em] text-white/85 uppercase">
              Trường Đại học Đại Nam
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                DNU <span className="text-[#FF944D]">UniEvent</span>
              </span>
              <span className="text-xs text-white/75">· Học để thay đổi</span>
            </div>
          </div>
        </div>

        {/* Bottom Institutional Info & Public Certificate Lookup */}
        <div className="relative z-10 mt-10 max-w-md space-y-4 lg:mt-auto">
          <div className="space-y-2">
            <div className="h-[3px] w-10 rounded-sm bg-[#F36F21]" aria-hidden="true" />
            <h1 className="m-0 text-xl font-bold leading-snug tracking-tight text-white sm:text-2xl lg:text-[1.75rem]">
              {showcaseTitle}
            </h1>
          </div>

          <div
            className="space-y-2.5 border-t pt-4 text-xs text-white/85"
            style={{ borderColor: 'rgba(255, 255, 255, 0.18)' }}
          >
            <div className="flex items-start gap-2 leading-relaxed">
              <EnvironmentOutlined
                aria-hidden="true"
                style={{ fontSize: 14, color: '#FF944D', marginTop: 2, flexShrink: 0 }}
              />
              <span>
                Phòng Công tác Sinh viên · Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội
              </span>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setVerifyModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:border-[#FF944D] hover:bg-white/15"
              >
                <SafetyCertificateOutlined aria-hidden="true" style={{ color: '#FF944D' }} />
                <span>Tra cứu &amp; Xác thực Chứng nhận Điện tử</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* RIGHT 55%: Flat Enterprise Form Stage */}
      <section
        className="relative flex flex-col justify-between"
        style={{
          background: token.colorBgContainer,
          borderLeft: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        {/* Top Accent Bar & Theme Switcher */}
        <div>
          <div
            aria-hidden="true"
            style={{ height: 3, width: '100%', background: token.colorPrimary }}
          />
          <div className="flex items-center justify-between px-6 pt-4 sm:px-8">
            <div className="flex items-center gap-2">
              <DnuBrandMark size="sm" variant="orange" />
              <span
                className="text-[15px] font-bold tracking-tight"
                style={{ color: token.colorText }}
              >
                DNU <span style={{ color: token.colorPrimary }}>UniEvent</span>
              </span>
            </div>
            <ThemeToggle />
          </div>
        </div>

        {/* Centered Auth Form Container */}
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-6 py-8 sm:px-8">
          <div className="mb-6">
            <Title level={3} style={{ margin: 0, fontWeight: 700, letterSpacing: '-0.01em' }}>
              {title}
            </Title>
            {subtitle ? (
              <Text
                type="secondary"
                style={{ display: 'block', marginTop: 6, fontSize: 13.5, lineHeight: 1.5 }}
              >
                {subtitle}
              </Text>
            ) : null}
          </div>

          {children}
        </div>

        {/* Minimal Administrative Footer */}
        <footer
          className="px-6 py-4 text-center"
          style={{ borderTop: `1px solid ${token.colorBorderSecondary}` }}
        >
          <Text type="secondary" style={{ fontSize: 12 }}>
            © 2026 Trường Đại học Đại Nam · Phòng Công tác Sinh viên
          </Text>
        </footer>
      </section>

      {/* Quick Public Certificate Verification Modal */}
      <Modal
        open={verifyModalOpen}
        onCancel={() => setVerifyModalOpen(false)}
        footer={null}
        centered
        title={
          <Space size={8}>
            <SafetyCertificateOutlined style={{ color: token.colorPrimary }} />
            <span>Tra cứu Chứng nhận Điện tử DNU</span>
          </Space>
        }
        destroyOnClose
      >
        <div className="space-y-3 pt-2">
          <Text type="secondary" style={{ display: 'block', fontSize: 13 }}>
            Nhập mã xác thực in trên Chứng nhận tham gia hoạt động sinh viên của Trường Đại học Đại Nam
            (ví dụ: <Text code>DNU-CERT-2026-...</Text>).
          </Text>
          <Input.Search
            size="large"
            value={certCode}
            onChange={(e) => setCertCode(e.target.value)}
            onSearch={handleVerifySearch}
            placeholder="Nhập mã xác thực DNU-CERT-..."
            enterButton="Tra cứu"
            allowClear
          />
        </div>
      </Modal>
    </div>
  );
}
