import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BulbOutlined,
  CalendarOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons';
import { Button, Card, Col, Row, Space, Tag, Typography, theme } from 'antd';
import { EventCover } from '@/components/ui/EventCover';
import { eventsApi } from '@/features/events/api';
import { EventRecommendationsResponse } from '@/features/events/types';
import { useAuthStore } from '@/store/authStore';
import { formatDateTime } from '@/utils/formatDate';

const { Text, Title } = Typography;

interface RecommendedEventsSectionProps {
  limit?: number;
}

export function RecommendedEventsSection({ limit = 2 }: RecommendedEventsSectionProps) {
  const { token } = theme.useToken();
  const userRole = useAuthStore((s) => s.user?.role);
  const [data, setData] = useState<EventRecommendationsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (userRole !== 'Student') {
      setData(null);
      return;
    }

    let active = true;
    setLoading(true);
    eventsApi
      .getRecommendations(limit)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userRole, limit]);

  if (userRole !== 'Student' || loading || !data || data.recommendations.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="recommended-events-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Space size={8}>
          <BulbOutlined aria-hidden="true" style={{ color: token.colorPrimary, fontSize: 16 }} />
          <Title
            id="recommended-events-heading"
            level={5}
            style={{ margin: 0, fontWeight: 700 }}
          >
            Đề xuất theo tiêu chí ĐRL còn thiếu
          </Title>
        </Space>
        {data.currentSemester ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            Học kỳ {data.currentSemester.code} · Đã tích lũy {data.totalEarnedPoints} điểm
          </Text>
        ) : null}
      </div>

      <Row gutter={[12, 12]}>
        {data.recommendations.slice(0, limit).map((rec) => {
          const ev = rec.event;
          const displayDrl = rec.effectiveDrlGain > 0 ? rec.effectiveDrlGain : ev.drlPoints;

          return (
            <Col key={ev.id} xs={24} lg={12}>
              <Card
                size="small"
                hoverable
                styles={{ body: { padding: 12 } }}
                style={{ height: '100%' }}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
                  <Link
                    to={`/events/${ev.id}`}
                    className="block aspect-video w-full shrink-0 overflow-hidden rounded-md sm:aspect-auto sm:w-40"
                    style={{ background: token.colorBgLayout }}
                  >
                    <EventCover
                      posterUrl={ev.posterUrl}
                      title={ev.title}
                      drlCategoryName={ev.drlCategoryName}
                      facultyName={ev.facultyName}
                    />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                    <div className="space-y-1.5">
                      <Space size={6} wrap>
                        <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
                          +{displayDrl} ĐRL
                        </Tag>
                        <Tag bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                          {ev.drlCategoryName}
                        </Tag>
                        {rec.categoryGapBefore > 0 ? (
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            Còn thiếu {rec.categoryGapBefore}đ
                          </Text>
                        ) : null}
                      </Space>

                      <Link
                        to={`/events/${ev.id}`}
                        className="line-clamp-1 block text-[14px] font-semibold no-underline"
                        style={{ color: token.colorText }}
                      >
                        {ev.title}
                      </Link>

                      <div className="space-y-0.5 text-xs">
                        <Text
                          type="secondary"
                          style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                        >
                          <CalendarOutlined aria-hidden="true" />
                          <span className="tabular-nums">{formatDateTime(ev.startTime)}</span>
                        </Text>
                        <Text
                          type="secondary"
                          ellipsis
                          style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                        >
                          <EnvironmentOutlined aria-hidden="true" />
                          <span>{ev.locationName}</span>
                        </Text>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <Text type="secondary" ellipsis style={{ fontSize: 11.5, maxWidth: '60%' }}>
                        {ev.facultyName}
                      </Text>
                      <Link to={`/events/${ev.id}`}>
                        <Button type="link" size="small" style={{ paddingInline: 0 }}>
                          Xem &amp; Đăng ký
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          );
        })}
      </Row>
    </section>
  );
}
