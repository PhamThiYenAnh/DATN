import { useMemo, useState } from 'react';
import {
  CalendarOutlined,
  ClockCircleOutlined,
  EnvironmentOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Badge,
  Calendar,
  Card,
  Col,
  Empty,
  Grid,
  List,
  Popover,
  Row,
  Space,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { CalendarProps } from 'antd';
import dayjs, { Dayjs } from 'dayjs';

const { Text } = Typography;

export interface CalendarDisplayEvent {
  id: string;
  eventId: string;
  title: string;
  startTime: string;
  endTime: string;
  locationName?: string;
  facultyName?: string;
  badgeText?: string;
  tone?: 'default' | 'registered' | 'conflict';
  conflictReason?: string;
}

interface EventCalendarProps {
  events: CalendarDisplayEvent[];
  onEventClick: (eventId: string) => void;
  initialView?: 'month' | 'week';
  showLegend?: boolean;
}

function toLocalDateKey(date: Dayjs): string {
  return date.format('YYYY-MM-DD');
}

function formatTimeShort(iso: string): string {
  return dayjs(iso).format('HH:mm');
}

function getToneBadgeProps(
  tone: CalendarDisplayEvent['tone'],
  primaryColor: string
): { status?: 'success' | 'warning'; color?: string } {
  if (tone === 'registered') return { status: 'success' };
  if (tone === 'conflict') return { status: 'warning' };
  return { color: primaryColor };
}

function getToneTagColor(tone: CalendarDisplayEvent['tone']): string {
  if (tone === 'registered') return 'success';
  if (tone === 'conflict') return 'warning';
  return 'orange';
}

export function EventCalendar({
  events,
  onEventClick,
  showLegend = true,
}: EventCalendarProps) {
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const isDesktop = screens.md ?? true;

  const [selectedDate, setSelectedDate] = useState<Dayjs>(() => dayjs());

  const eventsByDateKey = useMemo(() => {
    const map = new Map<string, CalendarDisplayEvent[]>();
    const sorted = [...events].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );
    for (const ev of sorted) {
      const key = dayjs(ev.startTime).format('YYYY-MM-DD');
      const existing = map.get(key) ?? [];
      existing.push(ev);
      map.set(key, existing);
    }
    return map;
  }, [events]);

  const selectedDateKey = toLocalDateKey(selectedDate);
  const selectedDayEvents = eventsByDateKey.get(selectedDateKey) ?? [];

  const cellRender: CalendarProps<Dayjs>['cellRender'] = (current, info) => {
    if (info.type === 'month') {
      const monthKey = current.format('YYYY-MM');
      const monthCount = events.filter(
        (ev) => dayjs(ev.startTime).format('YYYY-MM') === monthKey
      ).length;
      if (monthCount === 0) return info.originNode;
      return (
        <div className="pt-1">
          <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
            {monthCount} sự kiện
          </Tag>
        </div>
      );
    }

    if (info.type !== 'date') return info.originNode;

    const key = toLocalDateKey(current);
    const dayEvents = eventsByDateKey.get(key) ?? [];
    if (dayEvents.length === 0) return null;

    if (!isDesktop) {
      const hasRegistered = dayEvents.some((e) => e.tone === 'registered');
      const hasConflict = dayEvents.some((e) => e.tone === 'conflict');
      return (
        <div className="flex justify-center pt-0.5">
          <Badge
            color={hasRegistered ? token.colorSuccess : hasConflict ? token.colorWarning : token.colorPrimary}
          />
        </div>
      );
    }

    const popoverList = (
      <div style={{ width: 300 }}>
        <List<CalendarDisplayEvent>
          size="small"
          dataSource={dayEvents}
          renderItem={(ev) => (
            <List.Item
              key={ev.id}
              style={{ padding: '6px 0', cursor: 'pointer' }}
              onClick={() => onEventClick(ev.eventId)}
            >
              <div className="w-full space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <Text strong style={{ fontSize: 12.5 }}>
                    {ev.title}
                  </Text>
                  {ev.badgeText ? (
                    <Tag
                      color={getToneTagColor(ev.tone)}
                      bordered={false}
                      style={{ marginInlineEnd: 0, fontSize: 10, flexShrink: 0 }}
                    >
                      {ev.badgeText}
                    </Tag>
                  ) : null}
                </div>
                <Text type="secondary" style={{ fontSize: 11.5 }}>
                  {formatTimeShort(ev.startTime)} – {formatTimeShort(ev.endTime)}
                  {ev.locationName ? ` · ${ev.locationName}` : ''}
                </Text>
                {ev.conflictReason ? (
                  <Text type="warning" style={{ display: 'block', fontSize: 11 }}>
                    <WarningOutlined aria-hidden="true" /> {ev.conflictReason}
                  </Text>
                ) : null}
              </div>
            </List.Item>
          )}
        />
      </div>
    );

    return (
      <ul className="m-0 list-none space-y-1 p-0">
        {dayEvents.slice(0, 2).map((ev) => {
          const badgeProps = getToneBadgeProps(ev.tone, token.colorPrimary);
          return (
            <li key={ev.id}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEventClick(ev.eventId);
                }}
                title={
                  ev.conflictReason
                    ? `${ev.title} (${ev.conflictReason})`
                    : `${ev.title} (${formatTimeShort(ev.startTime)} – ${formatTimeShort(ev.endTime)})`
                }
                className="block w-full cursor-pointer truncate rounded border-0 bg-transparent px-1 py-0.5 text-left text-[11px] transition-colors hover:bg-slate-100 dark:hover:bg-white/10"
                style={{ color: token.colorText }}
              >
                <Badge
                  {...badgeProps}
                  text={
                    <span className="text-[11px]">
                      <strong>{formatTimeShort(ev.startTime)}</strong> {ev.title}
                    </span>
                  }
                />
              </button>
            </li>
          );
        })}
        {dayEvents.length > 2 ? (
          <li>
            <Popover
              title={`Sự kiện ngày ${current.format('DD/MM/YYYY')}`}
              content={popoverList}
              trigger="click"
            >
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                className="cursor-pointer border-0 bg-transparent px-1 text-[11px] font-semibold"
                style={{ color: token.colorPrimary }}
              >
                +{dayEvents.length - 2} sự kiện khác
              </button>
            </Popover>
          </li>
        ) : null}
      </ul>
    );
  };

  return (
    <Card size="small">
      {showLegend ? (
        <div
          className="mb-3 flex flex-wrap items-center gap-4 pb-3"
          style={{ borderBottom: `1px solid ${token.colorBorderSecondary}` }}
        >
          <Badge color={token.colorPrimary} text={<Text type="secondary" style={{ fontSize: 12 }}>Sự kiện mở đăng ký</Text>} />
          <Badge status="success" text={<Text type="secondary" style={{ fontSize: 12 }}>Sự kiện đã đăng ký</Text>} />
          <Badge status="warning" text={<Text type="secondary" style={{ fontSize: 12 }}>Trùng khung giờ lịch đã xác nhận</Text>} />
        </div>
      ) : null}

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={17}>
          <Calendar
            value={selectedDate}
            onSelect={(date) => setSelectedDate(date)}
            onPanelChange={(date) => setSelectedDate(date)}
            fullscreen={isDesktop}
            cellRender={cellRender}
          />
        </Col>

        <Col xs={24} xl={7}>
          <div
            className="h-full rounded-lg p-3.5"
            style={{
              background: token.colorBgLayout,
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <Space size={6}>
                <CalendarOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
                <Text strong style={{ fontSize: 13.5 }}>
                  Ngày {selectedDate.format('DD/MM/YYYY')}
                </Text>
              </Space>
              <Tag bordered={false} style={{ marginInlineEnd: 0 }}>
                {selectedDayEvents.length} sự kiện
              </Tag>
            </div>

            {selectedDayEvents.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Không có sự kiện trong ngày này"
                style={{ marginBlock: 28 }}
              />
            ) : (
              <List<CalendarDisplayEvent>
                dataSource={selectedDayEvents}
                split={false}
                renderItem={(ev) => (
                  <List.Item key={ev.id} style={{ padding: '4px 0' }}>
                    <Card
                      size="small"
                      hoverable
                      onClick={() => onEventClick(ev.eventId)}
                      style={{ width: '100%' }}
                      styles={{ body: { padding: 12 } }}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <Text strong style={{ fontSize: 13, lineHeight: 1.4 }}>
                            {ev.title}
                          </Text>
                          {ev.badgeText ? (
                            <Tag
                              color={getToneTagColor(ev.tone)}
                              bordered={false}
                              style={{ marginInlineEnd: 0, fontSize: 11, flexShrink: 0 }}
                            >
                              {ev.badgeText}
                            </Tag>
                          ) : null}
                        </div>

                        <div className="space-y-0.5 text-xs">
                          <Text type="secondary" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                            <ClockCircleOutlined aria-hidden="true" />
                            <span className="tabular-nums">
                              {formatTimeShort(ev.startTime)} – {formatTimeShort(ev.endTime)}
                            </span>
                          </Text>
                          {ev.locationName ? (
                            <Text
                              type="secondary"
                              ellipsis
                              style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                            >
                              <EnvironmentOutlined aria-hidden="true" />
                              <span>{ev.locationName}</span>
                            </Text>
                          ) : null}
                        </div>

                        {ev.conflictReason ? (
                          <Text type="warning" style={{ display: 'block', fontSize: 11.5 }}>
                            <WarningOutlined aria-hidden="true" /> {ev.conflictReason}
                          </Text>
                        ) : null}
                      </div>
                    </Card>
                  </List.Item>
                )}
              />
            )}
          </div>
        </Col>
      </Row>
    </Card>
  );
}
