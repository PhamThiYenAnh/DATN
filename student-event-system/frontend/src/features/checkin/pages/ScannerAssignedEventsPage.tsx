import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Empty, Input, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CalendarOutlined,
  EnvironmentOutlined,
  ReloadOutlined,
  ScanOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { EventCover } from '@/components/ui/EventCover';
import { eventsApi } from '@/features/events/api';
import { EventSummary } from '@/features/events/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getEventStatusLabel } from '@/utils/labels';

const { Text } = Typography;

export function ScannerAssignedEventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAssignedEvents = useCallback(async () => {
    setLoading(true);
    try {
      const list = await eventsApi.getScannerAssignedEvents();
      setEvents(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được lịch trực soát vé.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssignedEvents();
  }, [loadAssignedEvents]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (ev) =>
        ev.title.toLowerCase().includes(q) ||
        ev.facultyName.toLowerCase().includes(q) ||
        ev.locationName.toLowerCase().includes(q) ||
        ev.managerName.toLowerCase().includes(q)
    );
  }, [events, search]);

  const columns: ColumnsType<EventSummary> = [
    {
      title: 'Sự kiện & Đơn vị tổ chức',
      key: 'event',
      width: 340,
      render: (_, ev) => (
        <div className="flex items-center gap-3">
          <div className="h-12 w-20 shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-100 dark:border-[#282D37] dark:bg-[#1E222B]">
            <EventCover
              posterUrl={ev.posterUrl}
              title={ev.title}
              drlCategoryName={ev.drlCategoryName}
              facultyName={ev.facultyName}
            />
          </div>
          <div className="min-w-0">
            <div className="line-clamp-2 font-semibold text-gray-900 dark:text-gray-100">
              {ev.title}
            </div>
            <Text type="secondary" className="text-xs">
              {ev.facultyName}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: 'Thời gian & Địa điểm',
      key: 'schedule',
      width: 240,
      render: (_, ev) => (
        <div className="space-y-1 text-xs">
          <div className="flex items-center gap-1.5 tabular-nums text-gray-800 dark:text-gray-200">
            <CalendarOutlined aria-hidden="true" className="text-[#F36F21]" />
            <span>{formatDateTime(ev.startTime)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            <EnvironmentOutlined aria-hidden="true" />
            <span className="truncate">{ev.locationName}</span>
          </div>
        </div>
      ),
    },
    {
      title: 'Chủ nhiệm phụ trách',
      dataIndex: 'managerName',
      key: 'managerName',
      width: 185,
      render: (name: string) => (
        <span className="inline-flex items-center gap-1.5 text-xs">
          <UserOutlined aria-hidden="true" className="text-gray-400" />
          {name}
        </span>
      ),
    },
    {
      title: 'Quy mô & Quy định cổng',
      key: 'capacity',
      width: 185,
      render: (_, ev) => (
        <Space direction="vertical" size={4}>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium tabular-nums">
            <TeamOutlined aria-hidden="true" className="text-gray-400" />
            {ev.registeredCount}/{ev.maxCapacity} sinh viên
          </span>
          {ev.requireCheckOut ? (
            <Tag color="warning" className="m-0">
              Điểm danh 2 lượt
            </Tag>
          ) : (
            <Tag className="m-0">Chỉ Check-in đầu giờ</Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (status: EventSummary['status']) => (
        <Tag color={status === 'Approved' ? 'success' : status === 'Completed' ? 'blue' : 'orange'}>
          {getEventStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 170,
      align: 'right',
      fixed: 'right',
      render: (_, ev) => (
        <Link to={`/scanner?eventId=${ev.id}`}>
          <Button type="primary" size="small" icon={<ScanOutlined aria-hidden="true" />}>
            Mở Trạm Soát Vé
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="m-0 text-xl font-bold text-gray-900 dark:text-gray-100">
            Sự kiện được Phân công Soát vé
          </h1>
          <Text type="secondary" className="text-sm">
            Danh sách các sự kiện bạn được Phòng CTSV hoặc Chủ nhiệm Sự kiện giao nhiệm vụ kiểm soát vé tại cổng hội trường.
          </Text>
        </div>
        <Button
          icon={<ReloadOutlined aria-hidden="true" />}
          onClick={() => void loadAssignedEvents()}
          loading={loading}
        >
          Làm mới
        </Button>
      </div>

      <Card size="small">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Input.Search
            allowClear
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên sự kiện, địa điểm, Khoa hoặc Chủ nhiệm..."
            className="max-w-md"
          />
          <Text type="secondary" className="text-xs tabular-nums">
            Tổng: {filteredEvents.length} sự kiện trực
          </Text>
        </div>
      </Card>

      <Card styles={{ body: { padding: 0 } }}>
        <Table<EventSummary>
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={filteredEvents}
          scroll={{ x: 1020 }}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Bạn hiện chưa được phân công trực soát vé cho sự kiện nào."
              />
            ),
          }}
        />
      </Card>
    </div>
  );
}
