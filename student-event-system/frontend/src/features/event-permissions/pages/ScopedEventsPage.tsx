import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CrownOutlined,
  QrcodeOutlined,
  SafetyOutlined,
  ScanOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Badge, Button, Card, Empty, Space, Table, Tag, Typography, theme } from 'antd';
import type { TableColumnsType } from 'antd';
import { DnuPageHeader } from '@/components/ui/DnuPageHeader';
import { eventPermissionsApi } from '@/features/event-permissions/api';
import {
  EVENT_PERMISSION_META,
  hasEventPermission,
  ScopedEventSummaryItem,
} from '@/features/event-permissions/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { getEventStatusLabel } from '@/utils/labels';

const { Text } = Typography;

export function ScopedEventsPage() {
  const { token } = theme.useToken();
  const [items, setItems] = useState<ScopedEventSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    eventPermissionsApi
      .getMyScopedEvents()
      .then((res) => {
        if (active) setItems(res);
      })
      .catch((err) => {
        if (active) {
          toast.error(
            err instanceof Error
              ? err.message
              : 'Không tải được danh sách sự kiện được phân quyền.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const columns: TableColumnsType<ScopedEventSummaryItem> = [
    {
      title: 'Sự kiện & Vai trò được giao',
      key: 'event',
      render: (_, { event: ev, staffRoleLabel, myEffectivePermissions }) => {
        const canManageCenter =
          hasEventPermission(myEffectivePermissions, 'ManageRegistrationsAndAppeals') ||
          hasEventPermission(myEffectivePermissions, 'ManageVip') ||
          hasEventPermission(myEffectivePermissions, 'ManagePermissions');
        return (
          <div className="min-w-[250px] space-y-1">
            <Space size={6} wrap>
              <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
                {staffRoleLabel || 'Nhân sự sự kiện'}
              </Tag>
              <Badge
                status={ev.status === 'Approved' ? 'success' : 'default'}
                text={
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {getEventStatusLabel(ev.status)}
                  </Text>
                }
              />
              {(ev.vipCapacity ?? 0) > 0 ? (
                <Tag
                  color="gold"
                  bordered={false}
                  icon={<CrownOutlined aria-hidden="true" />}
                  style={{ marginInlineEnd: 0, fontSize: 11 }}
                >
                  VIP {ev.vipOccupiedCount ?? 0}/{ev.vipCapacity}
                </Tag>
              ) : null}
            </Space>
            {canManageCenter ? (
              <Link
                to={`/scoped-events/${ev.id}/manage`}
                className="block text-[14px] font-semibold no-underline hover:underline"
                style={{ color: token.colorText }}
              >
                {ev.title}
              </Link>
            ) : (
              <Text strong style={{ display: 'block', fontSize: 14 }}>
                {ev.title}
              </Text>
            )}
            <Text type="secondary" style={{ fontSize: 12 }}>
              {ev.facultyName}
            </Text>
          </div>
        );
      },
    },
    {
      title: 'Thời gian & Địa điểm',
      key: 'schedule',
      width: 220,
      render: (_, { event: ev }) => (
        <div className="space-y-0.5 text-xs">
          <div className="tabular-nums font-medium">{formatDateTime(ev.startTime)}</div>
          <Text type="secondary" ellipsis style={{ display: 'block', maxWidth: 200, fontSize: 12 }}>
            {ev.locationName}
          </Text>
        </div>
      ),
    },
    {
      title: 'Phạm vi quyền trên sự kiện',
      key: 'permissions',
      width: 250,
      render: (_, { myEffectivePermissions }) => (
        <Space size={[4, 4]} wrap>
          {myEffectivePermissions.map((flag) => {
            const meta = EVENT_PERMISSION_META.find((m) => m.key === flag);
            return (
              <Tag key={flag} bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                {meta?.shortLabel ?? flag}
              </Tag>
            );
          })}
        </Space>
      ),
    },
    {
      title: 'Tác nghiệp',
      key: 'actions',
      width: 290,
      align: 'right',
      render: (_, { event: ev, myEffectivePermissions }) => {
        const canManageCenter =
          hasEventPermission(myEffectivePermissions, 'ManageRegistrationsAndAppeals') ||
          hasEventPermission(myEffectivePermissions, 'ManageVip') ||
          hasEventPermission(myEffectivePermissions, 'ManagePermissions');
        const canLiveQr = hasEventPermission(myEffectivePermissions, 'ProjectLiveQr');
        const canScan = hasEventPermission(myEffectivePermissions, 'OperateScanner');

        return (
          <Space size={6} wrap>
            {canManageCenter ? (
              <Link to={`/scoped-events/${ev.id}/manage`}>
                <Button type="primary" size="small" icon={<TeamOutlined aria-hidden="true" />}>
                  Trung tâm Điều hành
                </Button>
              </Link>
            ) : null}
            {canScan ? (
              <Link to={`/scoped-events/scan-ticket?eventId=${ev.id}`}>
                <Button size="small" icon={<ScanOutlined aria-hidden="true" />}>
                  Trạm Soát Vé
                </Button>
              </Link>
            ) : null}
            {canLiveQr ? (
              <Link to={`/scoped-events/${ev.id}/live-qr`}>
                <Button size="small" icon={<QrcodeOutlined aria-hidden="true" />}>
                  Chiếu QR 30s
                </Button>
              </Link>
            ) : null}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <DnuPageHeader
        title="Sự kiện được phân quyền"
        tags={
          <Tag color="orange" bordered={false} icon={<SafetyOutlined aria-hidden="true" />}>
            {items.length} nhiệm vụ
          </Tag>
        }
        subtitle="Danh sách các sự kiện Ban tổ chức đã giao nhiệm vụ cô lập cho bạn. Các nút tác nghiệp hiển thị đúng theo phạm vi quyền của từng sự kiện."
      />

      <Card styles={{ body: { padding: 0 } }}>
        <Table<ScopedEventSummaryItem>
          rowKey={(record) => record.event.id}
          loading={loading}
          columns={columns}
          dataSource={items}
          pagination={items.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
          scroll={{ x: 1040 }}
          size="middle"
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Bạn hiện chưa được phân quyền điều hành hoặc hỗ trợ riêng trên sự kiện nào."
              />
            ),
          }}
        />
      </Card>
    </div>
  );
}
