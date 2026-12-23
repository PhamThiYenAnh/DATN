import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckOutlined,
  CopyOutlined,
  CrownOutlined,
  EditOutlined,
  ExportOutlined,
  PlusOutlined,
  StopOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { vipGuestsApi } from '@/features/vip-guests/api';
import {
  EventVipGuestItem,
  EventVipGuestList,
  VipGuestStatus,
} from '@/features/vip-guests/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const { Text } = Typography;

const VIP_STATUS_META: Record<
  VipGuestStatus,
  { label: string; badgeStatus: 'warning' | 'success' | 'processing' | 'default' }
> = {
  Invited: { label: 'Đã gửi mời', badgeStatus: 'warning' },
  CheckedIn: { label: 'Đã điểm danh vào', badgeStatus: 'success' },
  CheckedOut: { label: 'Đã điểm danh ra', badgeStatus: 'processing' },
  Cancelled: { label: 'Đã hủy mời', badgeStatus: 'default' },
};

interface EventVipGuestsTabProps {
  eventId: string;
  onStatsChanged?: (stats: { vipCapacity: number; occupiedVipCount: number }) => void;
}

interface VipGuestFormValues {
  fullName: string;
  titleOrOrganization: string;
  seatLabel: string;
  phoneNumber?: string;
  email?: string;
  receptionNote?: string;
}

export function EventVipGuestsTab({ eventId, onStatsChanged }: EventVipGuestsTabProps) {
  const { token } = theme.useToken();
  const [form] = Form.useForm<VipGuestFormValues>();

  const [data, setData] = useState<EventVipGuestList | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EventVipGuestItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const onStatsChangedRef = useRef(onStatsChanged);
  useEffect(() => {
    onStatsChangedRef.current = onStatsChanged;
  }, [onStatsChanged]);

  const loadVipGuests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vipGuestsApi.listByEvent(eventId);
      setData(res);
      onStatsChangedRef.current?.({
        vipCapacity: res.vipCapacity,
        occupiedVipCount: res.occupiedVipCount,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách Khách VIP.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void loadVipGuests();
  }, [loadVipGuests]);

  function suggestSeatLabel(): string {
    const used = new Set(
      (data?.guests ?? [])
        .filter((g) => g.status !== 'Cancelled')
        .map((g) => g.seatLabel.trim().toUpperCase())
    );
    for (let i = 1; i <= 500; i++) {
      const candidate = `VIP-A${String(i).padStart(2, '0')}`;
      if (!used.has(candidate)) return candidate;
    }
    return `VIP-${(data?.guests.length ?? 0) + 1}`;
  }

  function openCreateModal() {
    setEditing(null);
    form.setFieldsValue({
      fullName: '',
      titleOrOrganization: '',
      email: '',
      phoneNumber: '',
      seatLabel: suggestSeatLabel(),
      receptionNote: '',
    });
    setModalOpen(true);
  }

  function openEditModal(guest: EventVipGuestItem) {
    setEditing(guest);
    form.setFieldsValue({
      fullName: guest.fullName,
      titleOrOrganization: guest.titleOrOrganization,
      email: guest.email ?? '',
      phoneNumber: guest.phoneNumber ?? '',
      seatLabel: guest.seatLabel,
      receptionNote: guest.receptionNote ?? '',
    });
    setModalOpen(true);
  }

  async function handleSubmit(values: VipGuestFormValues) {
    setSaving(true);
    try {
      if (editing) {
        await vipGuestsApi.update(eventId, editing.id, {
          fullName: values.fullName.trim(),
          titleOrOrganization: values.titleOrOrganization.trim(),
          email: values.email?.trim() || null,
          phoneNumber: values.phoneNumber?.trim() || null,
          seatLabel: values.seatLabel.trim(),
          receptionNote: values.receptionNote?.trim() || null,
        });
        toast.success(`Đã cập nhật thông tin Đại biểu ${values.fullName.trim()}.`);
      } else {
        const created = await vipGuestsApi.create(eventId, {
          fullName: values.fullName.trim(),
          titleOrOrganization: values.titleOrOrganization.trim(),
          email: values.email?.trim() || null,
          phoneNumber: values.phoneNumber?.trim() || null,
          seatLabel: values.seatLabel.trim() || null,
          receptionNote: values.receptionNote?.trim() || null,
        });
        toast.success(`Đã tạo Thiệp mời VIP (${created.ticketCode}) cho ${created.fullName}.`);
      }
      setModalOpen(false);
      await loadVipGuests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu thông tin Khách VIP thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelGuest(guest: EventVipGuestItem) {
    setCancellingId(guest.id);
    try {
      await vipGuestsApi.cancel(eventId, guest.id);
      toast.success(`Đã hủy Thiệp mời VIP của ${guest.fullName} và giải phóng ghế VIP.`);
      await loadVipGuests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy Thiệp mời VIP.');
    } finally {
      setCancellingId(null);
    }
  }

  async function handleCopyLink(guest: EventVipGuestItem) {
    const url = `${window.location.origin}/vip-ticket/${encodeURIComponent(guest.ticketCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(guest.id);
      toast.success('Đã sao chép đường dẫn Thiệp mời VIP!');
      window.setTimeout(() => setCopiedId((prev) => (prev === guest.id ? null : prev)), 2000);
    } catch {
      toast.info(`Đường dẫn Thiệp mời VIP: ${url}`);
    }
  }

  const vipDisabled = (data?.vipCapacity ?? 0) <= 0;
  const isVipFull = data ? data.vipCapacity > 0 && data.remainingVipSeats <= 0 : false;

  const columns: TableColumnsType<EventVipGuestItem> = [
    {
      title: 'Đại biểu & Chức danh / Đơn vị',
      key: 'guest',
      render: (_, g) => (
        <div className={g.status === 'Cancelled' ? 'opacity-55' : undefined}>
          <Text strong style={{ display: 'block', fontSize: 13.5 }}>
            {g.fullName}
          </Text>
          <Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
            {g.titleOrOrganization}
          </Text>
          {g.phoneNumber || g.email ? (
            <Text type="secondary" style={{ display: 'block', fontSize: 11.5 }}>
              {[g.phoneNumber, g.email].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      title: 'Ghế ưu tiên',
      dataIndex: 'seatLabel',
      key: 'seatLabel',
      width: 130,
      render: (seat: string) => (
        <Tag
          color="gold"
          icon={<CrownOutlined aria-hidden="true" />}
          style={{ marginInlineEnd: 0, fontWeight: 600 }}
        >
          {seat}
        </Tag>
      ),
    },
    {
      title: 'Mã Thiệp VIP',
      dataIndex: 'ticketCode',
      key: 'ticketCode',
      width: 210,
      render: (code: string) => (
        <Text code copyable style={{ fontSize: 12 }}>
          {code}
        </Text>
      ),
    },
    {
      title: 'Trạng thái đón tiếp',
      key: 'status',
      width: 185,
      render: (_, g) => {
        const meta = VIP_STATUS_META[g.status];
        return (
          <div className="space-y-0.5">
            <Badge status={meta.badgeStatus} text={meta.label} />
            {g.checkInTime ? (
              <Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                Vào: {formatDateTime(g.checkInTime)}
                {g.verifiedByName ? ` (${g.verifiedByName})` : ''}
              </Text>
            ) : null}
          </div>
        );
      },
    },
    {
      title: 'Ghi chú Lễ tân',
      dataIndex: 'receptionNote',
      key: 'receptionNote',
      width: 200,
      render: (note?: string | null) =>
        note ? <Text style={{ fontSize: 12 }}>{note}</Text> : <Text type="secondary">—</Text>,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 260,
      align: 'right',
      render: (_, g) => {
        const isCancelled = g.status === 'Cancelled';
        return (
          <Space size={4} wrap>
            <Tooltip title="Mở Thiệp mời công khai">
              <a
                href={`/vip-ticket/${encodeURIComponent(g.ticketCode)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button size="small" icon={<ExportOutlined aria-hidden="true" />}>
                  Thiệp
                </Button>
              </a>
            </Tooltip>
            <Tooltip title="Sao chép đường dẫn Thiệp mời">
              <Button
                size="small"
                icon={
                  copiedId === g.id ? (
                    <CheckOutlined aria-hidden="true" style={{ color: token.colorSuccess }} />
                  ) : (
                    <CopyOutlined aria-hidden="true" />
                  )
                }
                onClick={() => void handleCopyLink(g)}
              >
                {copiedId === g.id ? 'Đã chép' : 'Link'}
              </Button>
            </Tooltip>
            {!isCancelled ? (
              <Button
                size="small"
                icon={<EditOutlined aria-hidden="true" />}
                onClick={() => openEditModal(g)}
              >
                Sửa
              </Button>
            ) : null}
            {g.status === 'Invited' ? (
              <Popconfirm
                title="Hủy Thiệp mời VIP này?"
                description={`Hủy thiệp ${g.ticketCode} của ${g.fullName} và giải phóng ghế ${g.seatLabel}.`}
                okText="Hủy mời"
                cancelText="Giữ lại"
                okButtonProps={{ danger: true, loading: cancellingId === g.id }}
                onConfirm={() => void handleCancelGuest(g)}
              >
                <Button
                  danger
                  size="small"
                  icon={<StopOutlined aria-hidden="true" />}
                  loading={cancellingId === g.id}
                >
                  Hủy
                </Button>
              </Popconfirm>
            ) : null}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      {data ? (
        <Row gutter={[12, 12]}>
          <Col xs={12} sm={6}>
            <Card size="small">
              <Statistic
                title="Quỹ ghế VIP"
                value={data.occupiedVipCount}
                suffix={`/ ${data.vipCapacity}`}
                valueStyle={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: '#D97706',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small">
              <Statistic
                title="Đại biểu ngoài trường"
                value={data.externalVipCount}
                valueStyle={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small">
              <Statistic
                title="SV nâng hạng VIP"
                value={data.upgradedStudentVipCount}
                valueStyle={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: token.colorPrimary,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small">
              <Statistic
                title="Ghế VIP còn trống"
                value={data.remainingVipSeats}
                valueStyle={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: token.colorSuccess,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </Card>
          </Col>
        </Row>
      ) : null}

      {/* Header Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Text strong style={{ display: 'block', fontSize: 15 }}>
            Danh sách Đại biểu &amp; Khách mời VIP
          </Text>
          <Text type="secondary" style={{ fontSize: 12.5 }}>
            Đại biểu VIP nhận Thiệp mời Điện tử QR công khai (không cần đăng nhập) và có cảnh báo
            lễ tân riêng tại trạm soát vé.
          </Text>
        </div>

        <Button
          type="primary"
          icon={<PlusOutlined aria-hidden="true" />}
          disabled={vipDisabled || isVipFull}
          onClick={openCreateModal}
        >
          Tạo Thiệp mời Khách VIP
        </Button>
      </div>

      {vipDisabled ? (
        <Alert
          type="warning"
          showIcon
          message="Sự kiện chưa cấu hình Quỹ ghế Khách VIP (đang bằng 0)"
          description="Vui lòng mở Chỉnh sửa sự kiện và đặt số lượng ghế khu VIP (VD: 20 ghế) trước khi phát hành Thiệp mời Đại biểu."
        />
      ) : null}

      {/* VIP Guest Table */}
      <Table<EventVipGuestItem>
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={data?.guests ?? []}
        pagination={
          (data?.guests.length ?? 0) > 10 ? { pageSize: 10, showSizeChanger: false } : false
        }
        scroll={{ x: 1040 }}
        size="middle"
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Chưa có Thiệp mời Đại biểu / Khách VIP nào được phát hành cho sự kiện này."
            />
          ),
        }}
      />

      {/* Create / Edit VIP Guest Modal */}
      <Modal
        open={modalOpen}
        onCancel={() => {
          if (!saving) setModalOpen(false);
        }}
        centered
        width={540}
        destroyOnClose
        maskClosable={!saving}
        title={editing ? 'Chỉnh sửa Thiệp mời VIP' : 'Tạo Thiệp mời Khách VIP'}
        okText={editing ? 'Lưu thay đổi' : 'Phát hành Thiệp mời VIP'}
        cancelText="Đóng"
        confirmLoading={saving}
        onOk={() => form.submit()}
      >
        <Form<VipGuestFormValues>
          form={form}
          layout="vertical"
          requiredMark="optional"
          className="pt-2"
          onFinish={(values) => void handleSubmit(values)}
        >
          <Form.Item
            name="fullName"
            label="Họ và tên Đại biểu / Khách VIP"
            rules={[{ required: true, message: 'Vui lòng nhập họ và tên Đại biểu.' }]}
          >
            <Input maxLength={150} placeholder="VD: PGS.TS. Phạm Văn Hồng" />
          </Form.Item>

          <Form.Item
            name="titleOrOrganization"
            label="Chức danh / Đơn vị công tác"
            rules={[{ required: true, message: 'Vui lòng nhập chức danh hoặc đơn vị công tác.' }]}
          >
            <Input maxLength={200} placeholder="VD: Giám đốc Nhân sự FPT Software" />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="seatLabel"
                label="Số ghế / Khu Đại biểu"
                rules={[{ required: true, message: 'Vui lòng nhập mã ghế VIP.' }]}
              >
                <Input
                  maxLength={50}
                  placeholder="VIP-A01"
                  style={{ fontFamily: 'monospace', fontWeight: 600 }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="phoneNumber" label="Số điện thoại">
                <Input type="tel" maxLength={30} placeholder="0901234567" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="email"
            label="Email nhận Thiệp mời (không bắt buộc)"
            rules={[{ type: 'email', message: 'Email không đúng định dạng.' }]}
          >
            <Input type="email" maxLength={150} placeholder="daibieu@doitac.vn" />
          </Form.Item>

          <Form.Item name="receptionNote" label="Ghi chú đón tiếp Lễ tân tại cổng">
            <Input.TextArea
              rows={2}
              maxLength={300}
              placeholder="VD: Đón tại sảnh GD1, dẫn lên hàng ghế Đại biểu 1..."
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
