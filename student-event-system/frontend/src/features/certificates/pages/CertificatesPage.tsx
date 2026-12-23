import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CopyOutlined,
  DownloadOutlined,
  ExportOutlined,
  EyeOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Empty,
  Grid,
  List,
  Modal,
  Skeleton,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { certificatesApi } from '@/features/certificates/api';
import { CertificateItem } from '@/features/certificates/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const { Title, Text } = Typography;

export function CertificatesPage() {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const isDesktop = screens.md ?? true;

  const [items, setItems] = useState<CertificateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    cert: CertificateItem;
    blobUrl: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    certificatesApi
      .getMyCertificates()
      .then((res) => {
        if (active) setItems(res);
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof Error ? err.message : 'Không tải được danh sách chứng nhận.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Clean up Object URL on modal close / unmount
  useEffect(() => {
    const currentUrl = previewState?.blobUrl;
    return () => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [previewState?.blobUrl]);

  async function handleDownload(cert: CertificateItem) {
    setDownloadingId(cert.id);
    try {
      await certificatesApi.downloadPdf(cert.id, `Certificate_${cert.verificationCode}.pdf`);
      toast.success('Đã tải tệp PDF chứng nhận.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tải PDF.');
    } finally {
      setDownloadingId(null);
    }
  }

  async function handlePreview(cert: CertificateItem) {
    setPreviewLoadingId(cert.id);
    try {
      const blob = await certificatesApi.fetchPdfBlob(cert.id);
      const blobUrl = URL.createObjectURL(blob);
      setPreviewState({ cert, blobUrl });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tải bản xem trước PDF.');
    } finally {
      setPreviewLoadingId(null);
    }
  }

  function handleCopyCode(code: string) {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(code)
      .then(() => toast.success('Đã sao chép mã xác thực chứng nhận.'))
      .catch(() => {});
  }

  const columns: TableColumnsType<CertificateItem> = [
    {
      title: 'Sự kiện & Đơn vị chủ trì',
      dataIndex: 'eventTitle',
      key: 'eventTitle',
      render: (_, cert) => (
        <div className="min-w-[220px] space-y-0.5">
          <Text strong style={{ display: 'block', fontSize: 13.5 }}>
            {cert.eventTitle}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {cert.facultyName} · Tổ chức: {formatDateTime(cert.eventStartTime)}
          </Text>
        </div>
      ),
    },
    {
      title: 'Ngày cấp',
      dataIndex: 'issuedAt',
      key: 'issuedAt',
      width: 155,
      render: (iso: string) => (
        <span className="tabular-nums text-xs">{formatDateTime(iso)}</span>
      ),
    },
    {
      title: 'Mã xác thực',
      dataIndex: 'verificationCode',
      key: 'verificationCode',
      width: 240,
      render: (code: string) => (
        <Space size={4}>
          <code
            className="rounded px-2 py-0.5 font-mono text-xs font-semibold"
            style={{
              background: token.colorBgLayout,
              color: token.colorPrimary,
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            {code}
          </code>
          <Tooltip title="Sao chép mã xác thực">
            <Button
              type="text"
              size="small"
              aria-label="Sao chép mã xác thực"
              icon={<CopyOutlined aria-hidden="true" />}
              onClick={() => handleCopyCode(code)}
            />
          </Tooltip>
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 320,
      align: 'right',
      render: (_, cert) => (
        <Space size={6} wrap>
          <Tooltip title="Xem trước PDF">
            <Button
              size="small"
              icon={<EyeOutlined aria-hidden="true" />}
              loading={previewLoadingId === cert.id}
              onClick={() => void handlePreview(cert)}
            >
              Xem trước
            </Button>
          </Tooltip>
          <Link to={`/verify/${cert.verificationCode}`}>
            <Button size="small" icon={<ExportOutlined aria-hidden="true" />}>
              Xác thực
            </Button>
          </Link>
          <Button
            type="primary"
            size="small"
            icon={<DownloadOutlined aria-hidden="true" />}
            loading={downloadingId === cert.id}
            onClick={() => void handleDownload(cert)}
          >
            Tải chứng nhận PDF
          </Button>
        </Space>
      ),
    },
  ];

  if (loading) {
    return (
      <Card>
        <Skeleton active paragraph={{ rows: 5 }} />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
            Chứng nhận điện tử của tôi
          </Title>
          <Text type="secondary" style={{ fontSize: 13.5 }}>
            Mỗi chứng nhận PDF có mã QR tra cứu xác thực công khai trực tuyến không cần đăng nhập.
          </Text>
        </div>

        <Tag
          color="success"
          bordered={false}
          icon={<SafetyCertificateOutlined aria-hidden="true" />}
          style={{ marginInlineEnd: 0, fontSize: 13, padding: '4px 10px' }}
        >
          {items.length} chứng nhận đã cấp
        </Tag>
      </div>

      {items.length === 0 ? (
        <Card>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <span className="text-sm">
                Bạn chưa có chứng nhận nào. Sau khi điểm danh hoàn thành sự kiện, hãy gửi đánh giá
                tại mục <strong>Vé của tôi</strong> hoặc <strong>Điểm rèn luyện</strong> để mở khóa
                chứng nhận PDF.
              </span>
            }
          >
            <Space>
              <Link to="/student/registrations">
                <Button type="primary">Đến Vé của tôi</Button>
              </Link>
              <Link to="/student/drl">
                <Button>Xem Điểm rèn luyện</Button>
              </Link>
            </Space>
          </Empty>
        </Card>
      ) : isDesktop ? (
        <Card styles={{ body: { padding: 0 } }}>
          <Table<CertificateItem>
            rowKey="id"
            columns={columns}
            dataSource={items}
            pagination={items.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
            scroll={{ x: 840 }}
            size="middle"
          />
        </Card>
      ) : (
        <List<CertificateItem>
          dataSource={items}
          split={false}
          renderItem={(cert) => (
            <List.Item key={cert.id} style={{ padding: '6px 0' }}>
              <Card size="small" style={{ width: '100%' }}>
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Tag color="success" bordered={false} style={{ marginInlineEnd: 0 }}>
                      Đã cấp chứng nhận
                    </Tag>
                    <Space size={4}>
                      <code
                        className="rounded px-2 py-0.5 font-mono text-xs font-semibold"
                        style={{
                          background: token.colorBgLayout,
                          color: token.colorPrimary,
                          border: `1px solid ${token.colorBorderSecondary}`,
                        }}
                      >
                        {cert.verificationCode}
                      </code>
                      <Button
                        type="text"
                        size="small"
                        aria-label="Sao chép mã xác thực"
                        icon={<CopyOutlined aria-hidden="true" />}
                        onClick={() => handleCopyCode(cert.verificationCode)}
                      />
                    </Space>
                  </div>

                  <div>
                    <Text strong style={{ display: 'block', fontSize: 14 }}>
                      {cert.eventTitle}
                    </Text>
                    <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>
                      {cert.facultyName} · Tổ chức: {formatDateTime(cert.eventStartTime)}
                    </Text>
                    <Text type="secondary" style={{ display: 'block', fontSize: 11.5, marginTop: 2 }}>
                      Ngày cấp: {formatDateTime(cert.issuedAt)}
                    </Text>
                  </div>

                  <Space size={8} wrap>
                    <Button
                      type="primary"
                      size="small"
                      icon={<DownloadOutlined aria-hidden="true" />}
                      loading={downloadingId === cert.id}
                      onClick={() => void handleDownload(cert)}
                    >
                      Tải chứng nhận PDF
                    </Button>
                    <Button
                      size="small"
                      icon={<EyeOutlined aria-hidden="true" />}
                      loading={previewLoadingId === cert.id}
                      onClick={() => void handlePreview(cert)}
                    >
                      Xem trước
                    </Button>
                    <Link to={`/verify/${cert.verificationCode}`}>
                      <Button size="small" icon={<ExportOutlined aria-hidden="true" />}>
                        Trang xác thực
                      </Button>
                    </Link>
                  </Space>
                </div>
              </Card>
            </List.Item>
          )}
        />
      )}

      {/* Inline PDF Preview Modal */}
      <Modal
        open={Boolean(previewState)}
        onCancel={() => setPreviewState(null)}
        centered
        width={920}
        destroyOnClose
        title={
          previewState ? (
            <Space size={8}>
              <FileTextOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-semibold">
                  {previewState.cert.eventTitle}
                </div>
                <Text type="secondary" style={{ fontSize: 11.5, fontFamily: 'monospace' }}>
                  Mã xác thực: {previewState.cert.verificationCode}
                </Text>
              </div>
            </Space>
          ) : null
        }
        footer={
          previewState ? (
            <Space>
              <Button onClick={() => setPreviewState(null)}>Đóng</Button>
              <Button
                type="primary"
                icon={<DownloadOutlined aria-hidden="true" />}
                loading={downloadingId === previewState.cert.id}
                onClick={() => void handleDownload(previewState.cert)}
              >
                Tải PDF
              </Button>
            </Space>
          ) : null
        }
      >
        {previewState ? (
          <div
            className="overflow-hidden rounded-lg"
            style={{
              height: '70vh',
              background: token.colorBgLayout,
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <iframe
              src={previewState.blobUrl}
              title={`Chứng nhận ${previewState.cert.eventTitle}`}
              className="h-full w-full border-0 bg-white"
            />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
