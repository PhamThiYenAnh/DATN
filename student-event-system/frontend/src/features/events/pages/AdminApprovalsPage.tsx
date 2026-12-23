import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  EyeOutlined,
  HistoryOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Divider,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Space,
  Spin,
  Table,
  Tag,
  Timeline,
  Typography,
  theme,
} from 'antd';
import type { DescriptionsProps, TableColumnsType, TimelineItemProps } from 'antd';
import { DnuPageHeader } from '@/components/ui/DnuPageHeader';
import { eventsApi } from '@/features/events/api';
import { EventApprovalAction, EventDetail, EventSummary } from '@/features/events/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getEventStatusLabel } from '@/utils/labels';

const { Title, Text, Paragraph } = Typography;

const APPROVAL_ACTION_META: Record<
  EventApprovalAction,
  { label: string; tagColor: string; timelineColor: string }
> = {
  CreatedDraft: { label: 'Tạo nháp', tagColor: 'default', timelineColor: 'gray' },
  Submitted: { label: 'Gửi duyệt', tagColor: 'warning', timelineColor: 'orange' },
  Resubmitted: { label: 'Gửi duyệt lại', tagColor: 'warning', timelineColor: 'orange' },
  Approved: { label: 'Đã phê duyệt', tagColor: 'success', timelineColor: 'green' },
  Rejected: { label: 'Từ chối', tagColor: 'error', timelineColor: 'red' },
  Cancelled: { label: 'Đã hủy', tagColor: 'default', timelineColor: 'gray' },
};

export function AdminApprovalsPage() {
  const { token } = theme.useToken();
  const [rejectForm] = Form.useForm<{ reason: string }>();

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [approveTarget, setApproveTarget] = useState<EventSummary | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EventSummary | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [lastWarnings, setLastWarnings] = useState<string[]>([]);

  // Detail Drawer state
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<EventDetail | null>(null);

  const loadPending = useCallback(async () => {
    setLoading(true);
    try {
      setEvents(await eventsApi.getPending());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được sự kiện chờ duyệt.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPending();
  }, [loadPending]);

  async function openProposalDetail(ev: EventSummary) {
    setDetailDrawerOpen(true);
    setDetailLoading(true);
    setSelectedDetail(null);
    try {
      const detail = await eventsApi.getById(ev.id);
      setSelectedDetail(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chi tiết đề xuất.');
      setDetailDrawerOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleConfirmApprove() {
    if (!approveTarget) return;
    const target = approveTarget;
    setProcessingId(target.id);
    try {
      const res = await eventsApi.approve(target.id);
      if (res.scheduleConflictWarnings.length > 0) {
        setLastWarnings(res.scheduleConflictWarnings);
        toast.warning('Đã duyệt sự kiện nhưng phát hiện cảnh báo trùng địa điểm & khung giờ!');
      } else {
        setLastWarnings([]);
        toast.success(`Đã phê duyệt sự kiện "${target.title}".`);
      }
      setApproveTarget(null);
      if (selectedDetail?.id === target.id) {
        setDetailDrawerOpen(false);
        setSelectedDetail(null);
      }
      await loadPending();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Phê duyệt thất bại.');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleRejectFinish(values: { reason: string }) {
    if (!rejectTarget) return;
    setProcessingId(rejectTarget.id);
    try {
      await eventsApi.reject(rejectTarget.id, values.reason.trim());
      toast.info(`Đã từ chối sự kiện "${rejectTarget.title}".`);
      const rejectedId = rejectTarget.id;
      setRejectTarget(null);
      rejectForm.resetFields();
      if (selectedDetail?.id === rejectedId) {
        setDetailDrawerOpen(false);
        setSelectedDetail(null);
      }
      await loadPending();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Từ chối thất bại.');
    } finally {
      setProcessingId(null);
    }
  }

  const columns: TableColumnsType<EventSummary> = [
    {
      title: 'Đề xuất sự kiện',
      key: 'title',
      render: (_, ev) => (
        <div className="rounded-md min-w-[260px] space-y-1.5">
          <div>
            <button
              type="button"
              onClick={() => void openProposalDetail(ev)}
              className="cursor-pointer border-0 bg-transparent p-0 text-left text-[14px] font-semibold transition-colors hover:underline"
              style={{ color: token.colorText }}
            >
              {ev.title}
            </button>
          </div>
          <Space size={6} wrap>
            <Tag color="warning" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
              Chờ duyệt
            </Tag>
            <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
              +{ev.drlPoints} ĐRL ({ev.drlCategoryName})
            </Tag>
            {ev.requireCheckOut ? (
              <Tag bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                Điểm danh 2 lượt
              </Tag>
            ) : null}
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined aria-hidden="true" />}
              onClick={() => void openProposalDetail(ev)}
              style={{ paddingInline: 4, fontSize: 12 }}
            >
              Xem chi tiết đề xuất
            </Button>
          </Space>
        </div>
      ),
    },
    {
      title: 'Đơn vị & Chủ nhiệm',
      key: 'faculty',
      width: 210,
      render: (_, ev) => (
        <div className="space-y-0.5 text-xs">
          <Text strong style={{ display: 'block', fontSize: 12.5 }}>
            {ev.facultyName}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Chủ nhiệm: {ev.managerName}
          </Text>
        </div>
      ),
    },
    {
      title: 'Thời gian & Địa điểm',
      key: 'schedule',
      width: 230,
      render: (_, ev) => (
        <div className="space-y-0.5 text-xs">
          <div className="tabular-nums font-medium">{formatDateTime(ev.startTime)}</div>
          <Text type="secondary" ellipsis style={{ display: 'block', maxWidth: 210, fontSize: 12 }}>
            {ev.locationName}
          </Text>
        </div>
      ),
    },
    {
      title: 'Sức chứa',
      dataIndex: 'maxCapacity',
      key: 'maxCapacity',
      width: 100,
      align: 'center',
      render: (cap: number) => <span className="tabular-nums font-semibold">{cap} chỗ</span>,
    },
    {
      title: 'Quyết định',
      key: 'actions',
      width: 175,
      align: 'right',
      render: (_, ev) => (
        <Space size={6}>
          <Button
            type="primary"
            size="small"
            icon={<CheckCircleOutlined aria-hidden="true" />}
            disabled={processingId === ev.id}
            onClick={() => setApproveTarget(ev)}
          >
            Duyệt
          </Button>
          <Button
            danger
            size="small"
            icon={<CloseCircleOutlined aria-hidden="true" />}
            disabled={processingId === ev.id}
            onClick={() => {
              setRejectTarget(ev);
              rejectForm.resetFields();
            }}
          >
            Từ chối
          </Button>
        </Space>
      ),
    },
  ];

  const detailDescriptions: DescriptionsProps['items'] = selectedDetail
    ? [
        {
          key: 'faculty',
          label: 'Khoa / Đơn vị chủ trì',
          children: selectedDetail.facultyName,
        },
        {
          key: 'manager',
          label: 'Chủ nhiệm sự kiện',
          children: <Text strong>{selectedDetail.managerName}</Text>,
        },
        {
          key: 'drl',
          label: 'Điểm ĐRL & Tiêu chí',
          span: 2,
          children: (
            <Space size={6} wrap>
              <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
                +{selectedDetail.drlPoints} ĐRL
              </Tag>
              <span>{selectedDetail.drlCategoryName}</span>
            </Space>
          ),
        },
        {
          key: 'time',
          label: 'Thời gian diễn ra',
          span: 2,
          children: (
            <span className="tabular-nums">
              {formatDateTime(selectedDetail.startTime)} — {formatDateTime(selectedDetail.endTime)}
            </span>
          ),
        },
        {
          key: 'deadline',
          label: 'Hạn đăng ký',
          children: (
            <span className="tabular-nums">{formatDateTime(selectedDetail.registrationDeadline)}</span>
          ),
        },
        {
          key: 'capacity',
          label: 'Sức chứa & Điểm danh',
          children: (
            <span>
              {selectedDetail.maxCapacity} suất ·{' '}
              {selectedDetail.requireCheckOut ? '2 lượt (Vào & Ra)' : '1 lượt (Vào)'}
            </span>
          ),
        },
        {
          key: 'location',
          label: 'Địa điểm & GPS',
          span: 2,
          children: (
            <div>
              <Text strong>{selectedDetail.locationName}</Text>
              <Text type="secondary" style={{ display: 'block', fontSize: 12, fontFamily: 'monospace' }}>
                {selectedDetail.latitude != null && selectedDetail.longitude != null
                  ? `${selectedDetail.latitude}, ${selectedDetail.longitude} (bán kính ${selectedDetail.checkInRadiusMeters}m)`
                  : `Không gắn tọa độ GPS (bán kính ${selectedDetail.checkInRadiusMeters}m)`}
              </Text>
            </div>
          ),
        },
      ]
    : [];

  const approvalTimelineItems: TimelineItemProps[] = (selectedDetail?.approvalLogs ?? []).map(
    (log) => {
      const meta = APPROVAL_ACTION_META[log.action] ?? {
        label: log.action,
        tagColor: 'default',
        timelineColor: 'gray',
      };
      return {
        key: log.id,
        color: meta.timelineColor,
        children: (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Space size={6}>
                <Tag color={meta.tagColor} bordered={false} style={{ marginInlineEnd: 0 }}>
                  {meta.label}
                </Tag>
                <Text strong style={{ fontSize: 12.5 }}>
                  {log.actorName}
                </Text>
              </Space>
              <Text type="secondary" style={{ fontSize: 11.5 }}>
                {formatDateTime(log.createdAt)}
              </Text>
            </div>
            {log.note ? (
              <Text type="secondary" style={{ display: 'block', fontSize: 12.5 }}>
                {log.note}
              </Text>
            ) : null}
          </div>
        ),
      };
    }
  );

  return (
    <div className="space-y-5">
      <DnuPageHeader
        title="Phê duyệt Đề xuất Sự kiện"
        tags={
          <Tag color={events.length > 0 ? 'warning' : 'success'} bordered={false}>
            {events.length} đề xuất chờ duyệt
          </Tag>
        }
        subtitle="Kiểm tra tờ trình đề xuất, cảnh báo trùng lịch địa điểm và lịch sử xét duyệt trước khi công bố cho sinh viên."
      />

      {lastWarnings.length > 0 ? (
        <Alert
          type="warning"
          showIcon
          icon={<WarningOutlined aria-hidden="true" />}
          message="Cảnh báo trùng lịch địa điểm vừa phát hiện"
          description={
            <ul className="m-0 list-disc pl-4 text-xs">
              {lastWarnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          }
          closable
          onClose={() => setLastWarnings([])}
        />
      ) : null}

      <Card styles={{ body: { padding: 0 } }}>
        <Table<EventSummary>
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={events}
          pagination={events.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
          scroll={{ x: 1040 }}
          size="middle"
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Hiện không có đề xuất sự kiện nào đang chờ phê duyệt."
              />
            ),
          }}
        />
      </Card>

      {/* Proposal Detail Drawer (680px) */}
      <Drawer
        open={detailDrawerOpen}
        onClose={() => setDetailDrawerOpen(false)}
        width={680}
        destroyOnClose
        title="Chi tiết đề xuất sự kiện"
        aria-label="Chi tiết đề xuất sự kiện"
        footer={
          selectedDetail ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => setDetailDrawerOpen(false)}>Đóng</Button>
              <Button
                danger
                icon={<CloseCircleOutlined aria-hidden="true" />}
                disabled={processingId === selectedDetail.id}
                onClick={() => {
                  setRejectTarget(selectedDetail);
                  rejectForm.resetFields();
                }}
              >
                Từ chối
              </Button>
              <Button
                type="primary"
                icon={<CheckCircleOutlined aria-hidden="true" />}
                disabled={processingId === selectedDetail.id}
                onClick={() => setApproveTarget(selectedDetail)}
              >
                Phê duyệt sự kiện
              </Button>
            </div>
          ) : null
        }
      >
        {detailLoading || !selectedDetail ? (
          <div className="flex min-h-[240px] items-center justify-center">
            <Spin size="large" tip="Đang tải chi tiết đề xuất..." />
          </div>
        ) : (
          <div className="space-y-5">
            {selectedDetail.posterUrl ? (
              <div
                className="aspect-video w-full overflow-hidden rounded-lg"
                style={{ background: token.colorBgLayout }}
              >
                <img
                  src={selectedDetail.posterUrl}
                  alt={selectedDetail.title}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : null}

            <div className="space-y-2">
              <Space size={6} wrap>
                <Tag color="warning" bordered={false}>
                  {getEventStatusLabel(selectedDetail.status)}
                </Tag>
                <Tag color="orange" bordered={false} style={{ fontWeight: 600 }}>
                  +{selectedDetail.drlPoints} ĐRL
                </Tag>
              </Space>
              <Title level={4} style={{ margin: 0 }}>
                {selectedDetail.title}
              </Title>
            </div>

            {selectedDetail.scheduleConflictWarnings &&
            selectedDetail.scheduleConflictWarnings.length > 0 ? (
              <Alert
                type="warning"
                showIcon
                message="Phát hiện cảnh báo trùng địa điểm / khung giờ"
                description={
                  <ul className="m-0 list-disc pl-4 text-xs">
                    {selectedDetail.scheduleConflictWarnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                }
              />
            ) : null}

            <Descriptions
              bordered
              size="small"
              column={{ xs: 1, sm: 2 }}
              items={detailDescriptions}
            />

            <div>
              <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
                Nội dung tờ trình / Mô tả chi tiết
              </Text>
              <div
                className="rounded-lg p-3.5"
                style={{
                  background: token.colorBgLayout,
                  border: `1px solid ${token.colorBorderSecondary}`,
                }}
              >
                <Paragraph style={{ whiteSpace: 'pre-line', marginBottom: 0, fontSize: 13.5 }}>
                  {selectedDetail.description}
                </Paragraph>
              </div>
            </div>

            <Divider style={{ marginBlock: 12 }} />

            <div className="space-y-3">
              <Space size={6}>
                <HistoryOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
                <Text strong style={{ fontSize: 13.5 }}>
                  Lịch sử xét duyệt
                </Text>
              </Space>

              {approvalTimelineItems.length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có bản ghi lịch sử xét duyệt."
                />
              ) : (
                <Timeline items={approvalTimelineItems} />
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Confirm Approve Modal */}
      <Modal
        open={Boolean(approveTarget)}
        onCancel={() => {
          if (!processingId) setApproveTarget(null);
        }}
        centered
        width={460}
        destroyOnClose
        title="Xác nhận phê duyệt sự kiện"
        okText="Phê duyệt ngay"
        cancelText="Hủy"
        confirmLoading={Boolean(approveTarget && processingId === approveTarget.id)}
        onOk={() => void handleConfirmApprove()}
      >
        {approveTarget ? (
          <Paragraph style={{ marginTop: 8, marginBottom: 0 }}>
            Bạn có chắc chắn muốn phê duyệt sự kiện <Text strong>{approveTarget.title}</Text> để
            công khai cho sinh viên toàn trường đăng ký?
          </Paragraph>
        ) : null}
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onCancel={() => {
          if (!processingId) setRejectTarget(null);
        }}
        centered
        width={480}
        destroyOnClose
        title="Từ chối đề xuất sự kiện"
        okText="Xác nhận từ chối"
        cancelText="Đóng"
        okButtonProps={{
          danger: true,
          loading: Boolean(rejectTarget && processingId === rejectTarget.id),
        }}
        onOk={() => rejectForm.submit()}
      >
        {rejectTarget ? (
          <div className="space-y-3 pt-2">
            <Text type="secondary" style={{ display: 'block', fontSize: 13 }}>
              Nhập lý do từ chối cho đề xuất <Text strong>{rejectTarget.title}</Text>:
            </Text>
            <Form<{ reason: string }>
              form={rejectForm}
              layout="vertical"
              requiredMark={false}
              onFinish={(vals) => void handleRejectFinish(vals)}
            >
              <Form.Item
                name="reason"
                label="Lý do từ chối"
                rules={[{ required: true, message: 'Vui lòng nhập lý do từ chối.' }]}
              >
                <Input.TextArea
                  rows={3}
                  placeholder="VD: Trùng lịch hội trường, cần bổ sung kế hoạch an ninh..."
                />
              </Form.Item>
            </Form>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
