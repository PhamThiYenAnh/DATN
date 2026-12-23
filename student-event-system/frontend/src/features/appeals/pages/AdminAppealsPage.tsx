import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Empty,
  Form,
  Image,
  Input,
  Modal,
  Segmented,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExportOutlined,
  EyeOutlined,
  FilePdfOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { appealsApi } from '@/features/appeals/api';
import { AbsenceAppealItem, AppealStatus } from '@/features/appeals/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const { Text, Paragraph } = Typography;

type StatusFilter = 'ALL' | AppealStatus;

const statusLabel: Record<AppealStatus, string> = {
  Pending: 'Chờ xét duyệt',
  Approved: 'Đã chấp thuận',
  Rejected: 'Đã từ chối',
};

const statusColor: Record<AppealStatus, string> = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'error',
};

interface ApproveFormValues {
  reviewNote?: string;
}

interface RejectFormValues {
  reviewNote: string;
}

export function AdminAppealsPage() {
  const [appeals, setAppeals] = useState<AbsenceAppealItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Pending');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Approve modal
  const [approveTarget, setApproveTarget] = useState<AbsenceAppealItem | null>(null);
  const [approving, setApproving] = useState(false);
  const [approveForm] = Form.useForm<ApproveFormValues>();

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState<AbsenceAppealItem | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectForm] = Form.useForm<RejectFormValues>();

  const loadAppeals = useCallback(async (filter: StatusFilter) => {
    setLoading(true);
    try {
      const data = await appealsApi.list(filter === 'ALL' ? undefined : { status: filter });
      setAppeals(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách đơn giải trình.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAppeals(statusFilter);
  }, [statusFilter, loadAppeals]);

  const filteredAppeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return appeals;
    return appeals.filter(
      (item) =>
        item.studentName.toLowerCase().includes(q) ||
        (item.studentCode?.toLowerCase().includes(q) ?? false) ||
        item.studentEmail.toLowerCase().includes(q) ||
        item.eventTitle.toLowerCase().includes(q) ||
        item.reason.toLowerCase().includes(q)
    );
  }, [appeals, search]);

  function openApproveModal(item: AbsenceAppealItem) {
    approveForm.resetFields();
    setApproveTarget(item);
  }

  function openRejectModal(item: AbsenceAppealItem) {
    rejectForm.resetFields();
    setRejectTarget(item);
  }

  async function handleConfirmApprove(values: ApproveFormValues) {
    if (!approveTarget) return;
    setApproving(true);
    try {
      await appealsApi.approve(approveTarget.id, values.reviewNote);
      toast.success(
        `Đã chấp thuận đơn của ${approveTarget.studentName} và hoàn +${approveTarget.deductedPointsToRefund} điểm uy tín.`
      );
      setApproveTarget(null);
      await loadAppeals(statusFilter);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể chấp thuận đơn giải trình.');
    } finally {
      setApproving(false);
    }
  }

  async function handleConfirmReject(values: RejectFormValues) {
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      await appealsApi.reject(rejectTarget.id, values.reviewNote);
      toast.success(`Đã từ chối đơn giải trình của ${rejectTarget.studentName}.`);
      setRejectTarget(null);
      await loadAppeals(statusFilter);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể từ chối đơn giải trình.');
    } finally {
      setRejecting(false);
    }
  }

  const columns: ColumnsType<AbsenceAppealItem> = [
    {
      title: 'Sự kiện & Thời gian',
      key: 'event',
      width: 240,
      render: (_, item) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-gray-900 dark:text-gray-100">{item.eventTitle}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{item.eventFacultyName}</div>
          <div className="text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
            Sự kiện: {formatDateTime(item.eventStartTime)}
          </div>
          <div className="text-[11px] tabular-nums text-gray-400">
            Nộp đơn: {formatDateTime(item.createdAt)}
          </div>
        </div>
      ),
    },
    {
      title: 'Sinh viên',
      key: 'student',
      width: 210,
      render: (_, item) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-gray-900 dark:text-gray-100">{item.studentName}</div>
          {item.studentCode && <Text code>{item.studentCode}</Text>}
          <div className="text-xs text-gray-500 dark:text-gray-400">{item.studentEmail}</div>
          {item.facultyName && (
            <div className="text-[11px] text-gray-500 dark:text-gray-400">{item.facultyName}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Nội dung giải trình & Kết quả duyệt',
      key: 'reason',
      width: 290,
      render: (_, item) => (
        <div className="space-y-1.5">
          <Paragraph
            className="mb-0 whitespace-pre-line text-sm text-gray-800 dark:text-gray-200"
            ellipsis={{ rows: 4, expandable: true, symbol: 'Xem thêm' }}
          >
            {item.reason}
          </Paragraph>
          {item.status !== 'Pending' && (
            <div
              className={`rounded border px-2.5 py-1.5 text-xs ${
                item.status === 'Approved'
                  ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-300'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              <div className="font-medium">
                {item.status === 'Approved' ? 'Duyệt bởi' : 'Từ chối bởi'}{' '}
                {item.reviewedByName || 'Cán bộ quản lý'}
                {item.reviewedAt ? ` · ${formatDateTime(item.reviewedAt)}` : ''}
              </div>
              {item.reviewNote && <div className="mt-0.5">Ghi chú: {item.reviewNote}</div>}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Minh chứng',
      key: 'evidence',
      width: 145,
      align: 'center',
      render: (_, item) => {
        const isPdf = item.evidenceUrl.toLowerCase().endsWith('.pdf');
        if (isPdf) {
          return (
            <Button
              size="small"
              icon={<FilePdfOutlined aria-hidden="true" />}
              href={item.evidenceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Mở PDF
            </Button>
          );
        }
        return (
          <div className="flex flex-col items-center gap-1">
            <Image
              src={item.evidenceUrl}
              alt={`Minh chứng của ${item.studentName}`}
              width={104}
              height={68}
              className="rounded border border-gray-200 object-cover dark:border-gray-700"
              preview={{
                mask: (
                  <span className="inline-flex items-center gap-1 text-xs">
                    <EyeOutlined aria-hidden="true" />
                    Xem
                  </span>
                ),
              }}
            />
            <a
              href={item.evidenceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-gray-500 hover:text-[#F36F21]"
            >
              <ExportOutlined aria-hidden="true" />
              Tab mới
            </a>
          </div>
        );
      },
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 145,
      render: (_, item) => (
        <Space direction="vertical" size={4}>
          <Tag color={statusColor[item.status]}>{statusLabel[item.status]}</Tag>
          <Tag color="orange" className="tabular-nums">
            Hoàn +{item.deductedPointsToRefund}đ uy tín
          </Tag>
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 175,
      align: 'right',
      fixed: 'right',
      render: (_, item) =>
        item.status === 'Pending' ? (
          <Space direction="vertical" size={6} className="w-full">
            <Button
              type="primary"
              size="small"
              block
              icon={<CheckCircleOutlined aria-hidden="true" />}
              onClick={() => openApproveModal(item)}
            >
              Chấp thuận
            </Button>
            <Button
              danger
              size="small"
              block
              icon={<CloseCircleOutlined aria-hidden="true" />}
              onClick={() => openRejectModal(item)}
            >
              Từ chối
            </Button>
          </Space>
        ) : (
          <Text type="secondary" className="text-xs">
            Đã xử lý
          </Text>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="m-0 text-xl font-bold text-gray-900 dark:text-gray-100">
            Xét duyệt Giải trình Vắng mặt Có phép
          </h1>
          <Text type="secondary" className="text-sm">
            Đối chiếu minh chứng sinh viên nộp, duyệt chuyển trạng thái Vắng có phép để hoàn điểm uy tín hoặc từ chối kèm phản hồi.
          </Text>
        </div>
        <Button
          icon={<ReloadOutlined aria-hidden="true" />}
          onClick={() => void loadAppeals(statusFilter)}
          loading={loading}
        >
          Làm mới
        </Button>
      </div>

      {/* Filter Toolbar */}
      <Card size="small">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented<StatusFilter>
            value={statusFilter}
            onChange={(val) => setStatusFilter(val)}
            options={[
              { value: 'Pending', label: 'Chờ xét duyệt' },
              { value: 'Approved', label: 'Đã chấp thuận' },
              { value: 'Rejected', label: 'Đã từ chối' },
              { value: 'ALL', label: 'Tất cả' },
            ]}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Input.Search
              allowClear
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm sinh viên, MSSV, sự kiện..."
              className="w-64"
            />
            <Text type="secondary" className="text-xs tabular-nums">
              {filteredAppeals.length} đơn
            </Text>
          </div>
        </div>
      </Card>

      {/* Appeals Table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table<AbsenceAppealItem>
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={filteredAppeals}
          scroll={{ x: 1120 }}
          pagination={{
            pageSize: 10,
            hideOnSinglePage: true,
            showTotal: (total) => `Tổng ${total} đơn giải trình`,
          }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Không có đơn giải trình nào trong trạng thái này."
              />
            ),
          }}
        />
      </Card>

      {/* Approve Modal */}
      <Modal
        open={Boolean(approveTarget)}
        title="Chấp thuận đơn giải trình"
        onCancel={() => {
          if (!approving) setApproveTarget(null);
        }}
        onOk={() => approveForm.submit()}
        okText="Xác nhận Chấp thuận"
        cancelText="Hủy"
        confirmLoading={approving}
        destroyOnClose
        width={500}
      >
        {approveTarget && (
          <div className="mt-3 space-y-4">
            <Alert
              type="success"
              showIcon
              message={`Hoàn +${approveTarget.deductedPointsToRefund} điểm uy tín cho ${approveTarget.studentName}`}
              description={
                <span>
                  Chấp thuận đơn cho sự kiện <strong>{approveTarget.eventTitle}</strong> sẽ chuyển trạng thái
                  tham dự sang <strong>Vắng có phép</strong>, hoàn điểm uy tín đã trừ và tự động gỡ khóa tài
                  khoản nếu điểm đạt ≥ 55.
                </span>
              }
            />

            <Form<ApproveFormValues>
              form={approveForm}
              layout="vertical"
              onFinish={(values) => void handleConfirmApprove(values)}
            >
              <Form.Item name="reviewNote" label="Ghi chú phản hồi (không bắt buộc)" className="mb-0">
                <Input.TextArea
                  rows={3}
                  maxLength={1000}
                  showCount
                  placeholder="VD: Đã đối chiếu giấy xác nhận y tế hợp lệ."
                />
              </Form.Item>
            </Form>
          </div>
        )}
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        title="Từ chối đơn giải trình"
        onCancel={() => {
          if (!rejecting) setRejectTarget(null);
        }}
        onOk={() => rejectForm.submit()}
        okText="Xác nhận Từ chối"
        okButtonProps={{ danger: true }}
        cancelText="Hủy"
        confirmLoading={rejecting}
        destroyOnClose
        width={500}
      >
        {rejectTarget && (
          <div className="mt-3 space-y-4">
            <Alert
              type="warning"
              showIcon
              message={`Từ chối đơn của ${rejectTarget.studentName}`}
              description={
                <span>
                  Sự kiện: <strong>{rejectTarget.eventTitle}</strong>. Điểm uy tín đã trừ sẽ được giữ nguyên
                  sau khi từ chối.
                </span>
              }
            />

            <Form<RejectFormValues>
              form={rejectForm}
              layout="vertical"
              requiredMark="optional"
              onFinish={(values) => void handleConfirmReject(values)}
            >
              <Form.Item
                name="reviewNote"
                label="Lý do từ chối"
                rules={[
                  { required: true, whitespace: true, message: 'Vui lòng nhập lý do từ chối.' },
                  { min: 10, message: 'Lý do từ chối cần tối thiểu 10 ký tự.' },
                ]}
                className="mb-0"
              >
                <Input.TextArea
                  rows={3}
                  maxLength={1000}
                  showCount
                  placeholder="VD: Minh chứng bị mờ, không rõ ngày giờ trùng với thời gian diễn ra sự kiện."
                />
              </Form.Item>
            </Form>
          </div>
        )}
      </Modal>
    </div>
  );
}
