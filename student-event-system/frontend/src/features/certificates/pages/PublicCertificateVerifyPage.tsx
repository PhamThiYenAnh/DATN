import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircleOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Card,
  Descriptions,
  Divider,
  Input,
  Result,
  Space,
  Spin,
  Tag,
  Typography,
  Watermark,
  theme,
} from 'antd';
import type { DescriptionsProps } from 'antd';
import { certificatesApi } from '@/features/certificates/api';
import { PublicCertificateVerification } from '@/features/certificates/types';
import { formatDateTime } from '@/utils/formatDate';

const { Title, Text } = Typography;

export function PublicCertificateVerifyPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { token } = theme.useToken();

  const [searchCode, setSearchCode] = useState(code ?? '');
  const [data, setData] = useState<PublicCertificateVerification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSearchCode(code ?? '');
  }, [code]);

  useEffect(() => {
    if (!code) {
      setData(null);
      setError('Vui lòng nhập mã xác thực chứng nhận cần tra cứu.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    certificatesApi
      .verifyPublic(code)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setData(null);
        setError(err instanceof Error ? err.message : 'Mã chứng nhận không tồn tại.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [code]);

  function handleSearch(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;
    navigate(`/verify/${encodeURIComponent(trimmed)}`);
  }

  const verificationItems: DescriptionsProps['items'] = data
    ? [
        {
          key: 'verificationCode',
          label: 'Mã xác thực',
          span: 2,
          children: (
            <Text code copyable strong style={{ fontSize: 13.5 }}>
              {data.verificationCode}
            </Text>
          ),
        },
        {
          key: 'studentName',
          label: 'Họ và tên sinh viên',
          children: <Text strong>{data.studentName}</Text>,
        },
        {
          key: 'studentCode',
          label: 'Mã số sinh viên (MSSV)',
          children: data.studentCode ? (
            <Text code>{data.studentCode}</Text>
          ) : (
            <Text type="secondary">—</Text>
          ),
        },
        {
          key: 'eventTitle',
          label: 'Tên sự kiện tham gia',
          span: 2,
          children: <Text strong>{data.eventTitle}</Text>,
        },
        {
          key: 'facultyName',
          label: 'Khoa / Đơn vị tổ chức',
          children: data.facultyName,
        },
        {
          key: 'eventStartTime',
          label: 'Thời gian tổ chức',
          children: (
            <span className="tabular-nums">{formatDateTime(data.eventStartTime)}</span>
          ),
        },
        {
          key: 'drlStatus',
          label: 'Ghi nhận Điểm rèn luyện',
          children: (
            <Tag
              color="success"
              bordered={false}
              icon={<CheckCircleOutlined aria-hidden="true" />}
              style={{ marginInlineEnd: 0 }}
            >
              Đã xác nhận hoàn thành &amp; tích lũy ĐRL
            </Tag>
          ),
        },
        {
          key: 'issuedAt',
          label: 'Thời gian cấp chứng nhận',
          children: <span className="tabular-nums">{formatDateTime(data.issuedAt)}</span>,
        },
      ]
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-4">
      {/* Official Lookup Bar */}
      <Card>
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <SafetyCertificateOutlined
              aria-hidden="true"
              style={{ fontSize: 22, color: token.colorPrimary, marginTop: 2 }}
            />
            <div>
              <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
                Cổng Xác thực Chứng nhận Hoạt động Sinh viên Điện tử
              </Title>
              <Text type="secondary" style={{ fontSize: 13 }}>
                Phòng Công tác Sinh viên — Trường Đại học Đại Nam. Nhà tuyển dụng và đơn vị tiếp
                nhận có thể đối chiếu mã chứng nhận trực tiếp từ cơ sở dữ liệu chính thức.
              </Text>
            </div>
          </div>

          <Input.Search
            size="large"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            onSearch={handleSearch}
            placeholder="Nhập mã xác thực (VD: DNU-CERT-2026-XXXXXXXX)"
            enterButton={
              <Space size={6}>
                <SearchOutlined aria-hidden="true" />
                <span>Tra cứu mã chứng nhận</span>
              </Space>
            }
            allowClear
          />
        </div>
      </Card>

      {/* Verification Result */}
      {loading ? (
        <Card>
          <div className="flex min-h-[220px] items-center justify-center">
            <Spin size="large" tip="Đang xác thực mã chứng nhận..." />
          </div>
        </Card>
      ) : data && data.isValid ? (
        <Card styles={{ body: { padding: 0 } }}>
          <Watermark
            content="DNU VERIFIED"
            font={{ color: 'rgba(22, 163, 74, 0.08)', fontSize: 15 }}
            gap={[88, 88]}
          >
            <div className="p-6 sm:p-8">
              <Result
                status="success"
                title="CHỨNG NHẬN HỢP LỆ"
                subTitle="Thông tin văn bằng chứng nhận trùng khớp với cơ sở dữ liệu chính thức của Hệ thống DNU UniEvent — Trường Đại học Đại Nam."
                style={{ padding: '8px 0 20px' }}
              />

              <Descriptions
                bordered
                size="middle"
                column={{ xs: 1, sm: 2 }}
                items={verificationItems}
              />

              <Divider style={{ marginBlock: 20 }} />

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <Space size={6}>
                  <SafetyCertificateOutlined
                    aria-hidden="true"
                    style={{ color: token.colorSuccess }}
                  />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Dữ liệu xác thực trực tiếp từ Phòng Công tác Sinh viên — Trường Đại học Đại Nam.
                  </Text>
                </Space>
                <Tag color="green" bordered={false} style={{ marginInlineEnd: 0 }}>
                  Xác thực trực tuyến
                </Tag>
              </div>
            </div>
          </Watermark>
        </Card>
      ) : (
        <Card>
          <Result
            status="error"
            title="Không tìm thấy chứng nhận hợp lệ"
            subTitle={
              error ||
              'Mã chứng nhận không tồn tại trên hệ thống hoặc đã bị nhập sai. Vui lòng kiểm tra kỹ mã DNU-CERT-... in trên góc dưới bản chứng nhận PDF và thử lại.'
            }
          />
        </Card>
      )}
    </div>
  );
}
