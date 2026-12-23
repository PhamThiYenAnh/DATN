import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarOutlined,
  CheckCircleOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  StarOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Col,
  Empty,
  Progress,
  Row,
  Select,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { certificatesApi } from '@/features/certificates/api';
import { FeedbackModal } from '@/features/certificates/components/FeedbackModal';
import { drlApi } from '@/features/drl/api';
import { DrlAttendedEvent, DrlSummary } from '@/features/drl/types';
import { RecommendedEventsSection } from '@/features/events/components/RecommendedEventsSection';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const { Title, Text } = Typography;

export function DrlSummaryPage() {
  const { token } = theme.useToken();
  const [summary, setSummary] = useState<DrlSummary | null>(null);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [reviewTarget, setReviewTarget] = useState<{ eventId: string; eventTitle: string } | null>(
    null
  );

  const loadSummary = useCallback(async (semesterId?: string) => {
    setLoading(true);
    try {
      const data = await drlApi.getMySummary(semesterId || undefined);
      setSummary(data);
      if (!semesterId && data.selectedSemester) {
        setSelectedSemesterId(data.selectedSemester.id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được bảng điểm rèn luyện.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary(selectedSemesterId || undefined);
  }, [loadSummary, selectedSemesterId]);

  async function handleDownloadCert(certId: string, code: string) {
    try {
      await certificatesApi.downloadPdf(certId, `Certificate_${code}.pdf`);
      toast.success('Đã tải chứng nhận PDF.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chứng nhận.');
    }
  }

  const semesterOptions = useMemo(
    () =>
      (summary?.semesters ?? []).map((sem) => ({
        value: sem.id,
        label: `${sem.code} — ${sem.name}${sem.isCurrent ? ' (Hiện tại)' : ''}${sem.isLocked ? ' [Đã chốt sổ]' : ''}`,
      })),
    [summary?.semesters]
  );

  if (loading && !summary) {
    return (
      <Card>
        <Skeleton active paragraph={{ rows: 7 }} />
      </Card>
    );
  }

  if (!summary) return null;

  const activeSemester = summary.selectedSemester;
  const maxTotalPoints = summary.categories.reduce((acc, c) => acc + c.maxPoints, 0);
  const certifiedCount = summary.attendedEvents.filter((e) => Boolean(e.certificateId)).length;

  const columns: TableColumnsType<DrlAttendedEvent> = [
    {
      title: 'Sự kiện & Đơn vị tổ chức',
      dataIndex: 'eventTitle',
      key: 'eventTitle',
      render: (_, ev) => (
        <div className="min-w-[200px] space-y-0.5">
          <Text strong style={{ display: 'block', fontSize: 13.5 }}>
            {ev.eventTitle}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {ev.facultyName} · {formatDateTime(ev.startTime)}
          </Text>
        </div>
      ),
    },
    {
      title: 'Tiêu chí ĐRL',
      dataIndex: 'categoryCode',
      key: 'categoryCode',
      width: 140,
      render: (code: string, ev) => (
        <Space direction="vertical" size={2}>
          <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
            {code}
          </Tag>
          <Text type="secondary" style={{ fontSize: 11.5 }}>
            {ev.categoryName}
          </Text>
        </Space>
      ),
    },
    {
      title: 'Giờ Check-in / Check-out',
      key: 'attendanceTime',
      width: 210,
      render: (_, ev) => (
        <div className="space-y-0.5 text-xs tabular-nums">
          <div>
            <Text type="secondary">Vào: </Text>
            <span>{ev.checkInTime ? formatDateTime(ev.checkInTime) : '—'}</span>
          </div>
          {ev.checkOutTime ? (
            <div>
              <Text type="secondary">Ra: </Text>
              <span>{formatDateTime(ev.checkOutTime)}</span>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      title: 'Điểm cộng',
      dataIndex: 'drlPoints',
      key: 'drlPoints',
      width: 105,
      align: 'center',
      render: (pts: number) => (
        <Tag
          color="success"
          bordered={false}
          style={{ marginInlineEnd: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
        >
          +{pts}
        </Tag>
      ),
    },
    {
      title: 'Khảo sát & Chứng nhận',
      key: 'certificate',
      width: 170,
      align: 'right',
      render: (_, ev) => {
        if (!ev.hasFeedback) {
          return (
            <Button
              type="primary"
              size="small"
              icon={<StarOutlined aria-hidden="true" />}
              onClick={() => setReviewTarget({ eventId: ev.eventId, eventTitle: ev.eventTitle })}
            >
              Đánh giá
            </Button>
          );
        }
        if (ev.certificateId) {
          return (
            <Button
              size="small"
              icon={<SafetyCertificateOutlined aria-hidden="true" />}
              onClick={() =>
                void handleDownloadCert(
                  ev.certificateId!,
                  ev.certificateVerificationCode || 'CERT'
                )
              }
            >
              Tải PDF
            </Button>
          );
        }
        return (
          <Tag
            color="success"
            bordered={false}
            icon={<CheckCircleOutlined aria-hidden="true" />}
            style={{ marginInlineEnd: 0 }}
          >
            Đã đánh giá
          </Tag>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Semester Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Title level={3} style={{ margin: 0, fontWeight: 700 }}>
            Theo dõi Điểm rèn luyện (ĐRL)
          </Title>
          <Text type="secondary" style={{ fontSize: 13.5 }}>
            Tổng hợp điểm cộng đã áp dụng trần theo từng nhóm tiêu chí trong học kỳ đang chọn.
          </Text>
        </div>

        {semesterOptions.length > 0 ? (
          <Space size={8} wrap align="center">
            <CalendarOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
            <Select
              aria-label="Chọn học kỳ"
              style={{ minWidth: 260 }}
              value={selectedSemesterId || undefined}
              onChange={(val) => setSelectedSemesterId(val)}
              options={semesterOptions}
            />
            {activeSemester?.isLocked ? (
              <Tag
                color="warning"
                bordered={false}
                icon={<LockOutlined aria-hidden="true" />}
                style={{ marginInlineEnd: 0 }}
              >
                Đã chốt sổ
              </Tag>
            ) : activeSemester?.isCurrent ? (
              <Tag color="success" bordered={false} style={{ marginInlineEnd: 0 }}>
                Đang mở tích lũy
              </Tag>
            ) : null}
          </Space>
        ) : null}
      </div>

      {/* Semester Overview Strip */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic
              title={`Tổng điểm ĐRL học kỳ${activeSemester ? ` (${activeSemester.code})` : ''}`}
              value={summary.totalPoints}
              suffix={maxTotalPoints > 0 ? `/ ${maxTotalPoints} điểm` : 'điểm'}
              prefix={<TrophyOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />}
              valueStyle={{
                fontWeight: 700,
                color: token.colorPrimary,
                fontVariantNumeric: 'tabular-nums',
              }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic
              title="Hoạt động đã ghi nhận"
              value={summary.attendedEvents.length}
              suffix="sự kiện"
              valueStyle={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic
              title="Chứng nhận PDF đã cấp"
              value={certifiedCount}
              suffix={`/ ${summary.attendedEvents.length}`}
              valueStyle={{
                fontWeight: 700,
                color: token.colorSuccess,
                fontVariantNumeric: 'tabular-nums',
              }}
            />
          </Card>
        </Col>
      </Row>

      {/* TC1..TC4 Category Progress Cards */}
      <Row gutter={[16, 16]}>
        {summary.categories.map((cat) => {
          const pct = Math.min(
            100,
            Math.round((cat.earnedPoints / Math.max(1, cat.maxPoints)) * 100)
          );
          const isCapped = cat.earnedPoints >= cat.maxPoints;
          const remaining = Math.max(0, cat.maxPoints - cat.earnedPoints);

          return (
            <Col key={cat.categoryId} xs={24} sm={12} xl={6}>
              <Card size="small" style={{ height: '100%' }}>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Tag
                      color="orange"
                      bordered={false}
                      style={{ marginInlineEnd: 0, fontWeight: 700 }}
                    >
                      {cat.categoryCode}
                    </Tag>
                    <Text type="secondary" style={{ fontSize: 11.5 }}>
                      Trần: {cat.maxPoints} điểm
                    </Text>
                  </div>

                  <Statistic
                    value={cat.earnedPoints}
                    suffix={`/ ${cat.maxPoints}`}
                    valueStyle={{
                      fontSize: 22,
                      fontWeight: 700,
                      color: isCapped ? token.colorSuccess : token.colorText,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  />

                  <Progress
                    percent={pct}
                    size="small"
                    showInfo={false}
                    strokeColor={isCapped ? token.colorSuccess : token.colorPrimary}
                  />

                  <Text
                    strong
                    style={{
                      display: 'block',
                      fontSize: 12.5,
                      lineHeight: 1.4,
                      minHeight: 35,
                    }}
                  >
                    {cat.categoryName}
                  </Text>

                  <Text
                    type={isCapped ? 'success' : 'secondary'}
                    style={{ display: 'block', fontSize: 11.5 }}
                  >
                    {isCapped ? 'Đã đạt điểm trần tiêu chí' : `Có thể tích lũy thêm +${remaining}đ`}
                  </Text>
                </div>
              </Card>
            </Col>
          );
        })}
      </Row>

      {/* Smart DRL Gap Recommender */}
      <RecommendedEventsSection limit={4} />

      {/* Attended Events Table */}
      <Card
        title={`Lịch sử hoạt động được tính điểm (${summary.attendedEvents.length})`}
        styles={{ body: { padding: 0 } }}
      >
        <Table<DrlAttendedEvent>
          rowKey="eventId"
          loading={loading}
          columns={columns}
          dataSource={summary.attendedEvents}
          pagination={false}
          scroll={{ x: 760 }}
          size="middle"
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có sự kiện nào hoàn thành điểm danh trong học kỳ này."
              />
            ),
          }}
        />
      </Card>

      {reviewTarget ? (
        <FeedbackModal
          open={Boolean(reviewTarget)}
          eventId={reviewTarget.eventId}
          eventTitle={reviewTarget.eventTitle}
          onClose={() => setReviewTarget(null)}
          onSuccess={async () => {
            setReviewTarget(null);
            await loadSummary(selectedSemesterId || undefined);
          }}
        />
      ) : null}
    </div>
  );
}
