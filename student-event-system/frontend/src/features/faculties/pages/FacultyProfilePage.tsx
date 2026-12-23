import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeftOutlined,
  BellOutlined,
  CalendarOutlined,
  EnvironmentOutlined,
  MailOutlined,
  StarOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  Avatar,
  Button,
  Card,
  Col,
  Divider,
  Empty,
  Progress,
  Result,
  Row,
  Space,
  Spin,
  Statistic,
  Tabs,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TabsProps } from 'antd';
import { EventCover } from '@/components/ui/EventCover';
import { EventSummary } from '@/features/events/types';
import { facultiesApi } from '@/features/faculties/api';
import { FacultyProfile } from '@/features/faculties/types';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const { Title, Text, Paragraph } = Typography;

export function FacultyProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = theme.useToken();
  const user = useAuthStore((s) => s.user);

  const [profile, setProfile] = useState<FacultyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingFollow, setTogglingFollow] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    facultiesApi
      .getProfile(id)
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof Error ? err.message : 'Không tải được hồ sơ Khoa / Đơn vị.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  async function handleToggleFollow() {
    if (!profile) return;
    if (!user) {
      navigate('/login', { state: { from: location } });
      return;
    }
    if (user.role !== 'Student') {
      toast.info('Tính năng theo dõi Khoa / Đơn vị dành cho tài khoản Sinh viên.');
      return;
    }

    setTogglingFollow(true);
    try {
      const res = profile.isFollowedByMe
        ? await facultiesApi.unfollow(profile.id)
        : await facultiesApi.follow(profile.id);

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowedByMe: res.isFollowed,
              followerCount: res.followerCount,
            }
          : prev
      );
      toast.success(
        res.isFollowed
          ? `Đã theo dõi ${profile.name}. Bạn sẽ nhận thông báo khi có sự kiện mới!`
          : `Đã hủy theo dõi ${profile.name}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái theo dõi.');
    } finally {
      setTogglingFollow(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Spin size="large" tip="Đang tải hồ sơ Khoa / Đơn vị..." />
      </div>
    );
  }

  if (!profile) {
    return (
      <Card>
        <Result
          status="404"
          title="Không tìm thấy Khoa / Đơn vị"
          subTitle="Thông tin đơn vị đào tạo không tồn tại hoặc đã bị ngừng hoạt động."
          extra={
            <Link to="/events">
              <Button type="primary" icon={<ArrowLeftOutlined aria-hidden="true" />}>
                Quay lại Cổng sự kiện
              </Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const renderEventsGrid = (eventsList: EventSummary[], emptyText: string) => {
    if (eventsList.length === 0) {
      return (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={emptyText}
          style={{ marginBlock: 28 }}
        />
      );
    }

    return (
      <Row gutter={[16, 16]}>
        {eventsList.map((ev) => {
          const fillPercent = Math.min(
            100,
            Math.round((ev.registeredCount / Math.max(1, ev.maxCapacity)) * 100)
          );
          return (
            <Col key={ev.id} xs={24} md={12} xl={8}>
              <Card
                hoverable
                style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
                styles={{ body: { padding: 16, display: 'flex', flexDirection: 'column', flex: 1 } }}
                cover={
                  <Link
                    to={`/events/${ev.id}`}
                    className="block aspect-video w-full overflow-hidden"
                    style={{ background: token.colorBgLayout }}
                  >
                    <EventCover
                      posterUrl={ev.posterUrl}
                      title={ev.title}
                      drlCategoryName={ev.drlCategoryName}
                      facultyName={profile.name}
                    />
                  </Link>
                }
              >
                <Space size={6} wrap className="mb-2">
                  <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
                    +{ev.drlPoints} ĐRL
                  </Tag>
                  {ev.status === 'Completed' ? (
                    <Tag bordered={false} style={{ marginInlineEnd: 0 }}>
                      Đã kết thúc
                    </Tag>
                  ) : null}
                </Space>

                <Link
                  to={`/events/${ev.id}`}
                  className="line-clamp-2 min-h-[42px] text-[15px] font-semibold leading-snug no-underline hover:underline"
                  style={{ color: token.colorText }}
                >
                  {ev.title}
                </Link>

                <div className="mt-2.5 space-y-1 text-xs">
                  <Text
                    type="secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}
                  >
                    <CalendarOutlined aria-hidden="true" />
                    <span className="tabular-nums">{formatDateTime(ev.startTime)}</span>
                  </Text>
                  <Text
                    type="secondary"
                    ellipsis
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}
                  >
                    <EnvironmentOutlined aria-hidden="true" />
                    <span>{ev.locationName}</span>
                  </Text>
                </div>

                <div className="mt-auto pt-3">
                  <div className="mb-1 flex items-center justify-between text-xs tabular-nums">
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      <TeamOutlined aria-hidden="true" /> {ev.registeredCount}/{ev.maxCapacity} chỗ
                    </Text>
                  </div>
                  <Progress
                    percent={fillPercent}
                    size="small"
                    showInfo={false}
                    strokeColor={token.colorPrimary}
                  />
                </div>
              </Card>
            </Col>
          );
        })}
      </Row>
    );
  };

  const tabItems: TabsProps['items'] = [
    {
      key: 'upcoming',
      label: `Sự kiện sắp tới (${profile.upcomingEvents.length})`,
      children: renderEventsGrid(
        profile.upcomingEvents,
        'Khoa / Đơn vị hiện chưa có sự kiện sắp diễn ra.'
      ),
    },
    {
      key: 'completed',
      label: `Sự kiện đã kết thúc (${profile.completedEvents.length})`,
      children: renderEventsGrid(
        profile.completedEvents,
        'Khoa / Đơn vị chưa có sự kiện nào đã hoàn thành.'
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <Link to="/events">
          <Button
            type="text"
            size="small"
            icon={<ArrowLeftOutlined aria-hidden="true" />}
            style={{ paddingInline: 4 }}
          >
            Quay lại danh sách sự kiện
          </Button>
        </Link>
      </div>

      {/* Faculty Header Card */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <Avatar
              shape="square"
              size={64}
              style={{
                backgroundColor: token.colorPrimary,
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: 18,
                borderRadius: 10,
                flexShrink: 0,
              }}
            >
              {profile.code.slice(0, 4)}
            </Avatar>
            <div className="space-y-1">
              <Space size={8} wrap align="center">
                <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
                  {profile.name}
                </Title>
                <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0 }}>
                  {profile.code}
                </Tag>
              </Space>
              <Space size={12} wrap>
                <Text type="secondary" style={{ fontSize: 13 }}>
                  Trường Đại học Đại Nam (DNU)
                </Text>
                {profile.contactEmail ? (
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    <MailOutlined aria-hidden="true" style={{ marginRight: 5 }} />
                    {profile.contactEmail}
                  </Text>
                ) : null}
              </Space>
            </div>
          </div>

          {!user || user.role === 'Student' ? (
            <Button
              type={profile.isFollowedByMe ? 'default' : 'primary'}
              icon={<BellOutlined aria-hidden="true" />}
              loading={togglingFollow}
              onClick={() => void handleToggleFollow()}
            >
              {profile.isFollowedByMe
                ? `Đang theo dõi (${profile.followerCount})`
                : `Theo dõi Khoa / Đơn vị (${profile.followerCount})`}
            </Button>
          ) : null}
        </div>

        {profile.description ? (
          <Paragraph
            type="secondary"
            style={{ marginTop: 14, marginBottom: 0, whiteSpace: 'pre-line' }}
          >
            {profile.description}
          </Paragraph>
        ) : null}

        <Divider style={{ marginBlock: 18 }} />

        <Row gutter={[16, 16]}>
          <Col xs={12} sm={6}>
            <Statistic
              title="Sự kiện đã tổ chức"
              value={profile.totalOrganizedEvents}
              valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title="Lượt SV tham dự"
              value={profile.totalAttendedStudents}
              valueStyle={{
                fontWeight: 700,
                color: token.colorSuccess,
                fontVariantNumeric: 'tabular-nums',
              }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title={`Đánh giá TB (${profile.totalFeedbacks} lượt)`}
              value={profile.totalFeedbacks > 0 ? profile.averageRating.toFixed(1) : '—'}
              prefix={<StarOutlined aria-hidden="true" style={{ color: '#D97706' }} />}
              valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title="Sinh viên theo dõi"
              value={profile.followerCount}
              valueStyle={{
                fontWeight: 700,
                color: token.colorPrimary,
                fontVariantNumeric: 'tabular-nums',
              }}
            />
          </Col>
        </Row>
      </Card>

      <Card>
        <Tabs defaultActiveKey="upcoming" items={tabItems} />
      </Card>
    </div>
  );
}
