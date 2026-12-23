import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AppstoreOutlined,
  BankOutlined,
  CalendarOutlined,
  CrownOutlined,
  EnvironmentOutlined,
  QrcodeOutlined,
  ScheduleOutlined,
  TableOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Input,
  Pagination,
  Progress,
  Row,
  Segmented,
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
import type { Dayjs } from 'dayjs';
import { DnuPageHeader } from '@/components/ui/DnuPageHeader';
import { CalendarDisplayEvent, EventCalendar } from '@/components/ui/EventCalendar';
import { EventCover } from '@/components/ui/EventCover';
import { drlApi } from '@/features/drl/api';
import { eventsApi } from '@/features/events/api';
import { RecommendedEventsSection } from '@/features/events/components/RecommendedEventsSection';
import { DrlCategoryItem, EventSummary, FacultyCatalogItem } from '@/features/events/types';
import { registrationsApi } from '@/features/registrations/api';
import { RegistrationItem } from '@/features/registrations/types';
import { useAuthStore } from '@/store/authStore';
import { formatDateTime } from '@/utils/formatDate';
import { useDebounce } from '@/utils/useDebounce';

const { Text } = Typography;
const { RangePicker } = DatePicker;

type EventViewMode = 'grid' | 'table' | 'calendar';

export function EventListPage() {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);

  const role = user?.role ?? 'Student';
  const isStudent = role === 'Student';
  const isAdmin = role === 'Admin';
  const isEventManager = role === 'EventManager';
  const isStaffManager = isAdmin || isEventManager;
  const manageEventsUrl = isAdmin ? '/admin/events' : '/manager/events';

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [myRegistrations, setMyRegistrations] = useState<RegistrationItem[]>([]);
  const [studentDrlPoints, setStudentDrlPoints] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<EventViewMode>('grid');
  const [categories, setCategories] = useState<DrlCategoryItem[]>([]);
  const [faculties, setFaculties] = useState<FacultyCatalogItem[]>([]);
  const [openEventCount, setOpenEventCount] = useState<number | null>(null);

  // Filters
  const urlSearchQuery = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(urlSearchQuery);
  const debouncedSearch = useDebounce(search, 300);
  const [drlCategoryId, setDrlCategoryId] = useState<string | undefined>(undefined);
  const [facultyId, setFacultyId] = useState<string | undefined>(undefined);
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearch(urlSearchQuery);
    setPage(1);
  }, [urlSearchQuery]);

  useEffect(() => {
    let active = true;
    Promise.all([
      eventsApi.listDrlCategories(),
      eventsApi.listFaculties(),
      eventsApi.list({ status: 'Approved', page: 1, pageSize: 1 }),
    ])
      .then(([cats, facs, approvedRes]) => {
        if (!active) return;
        setCategories(cats);
        setFaculties(facs);
        setOpenEventCount(approvedRes.totalCount);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isStudent) {
      setMyRegistrations([]);
      setStudentDrlPoints(null);
      return;
    }

    let active = true;
    Promise.all([
      registrationsApi.getMyRegistrations().catch(() => []),
      drlApi.getMySummary().catch(() => null),
    ]).then(([regs, drl]) => {
      if (!active) return;
      setMyRegistrations(regs);
      setStudentDrlPoints(drl ? drl.totalPoints : 0);
    });

    return () => {
      active = false;
    };
  }, [isStudent]);

  const fromIso = dateRange?.[0] ? dateRange[0].startOf('day').toISOString() : undefined;
  const toIso = dateRange?.[1] ? dateRange[1].endOf('day').toISOString() : undefined;

  useEffect(() => {
    let active = true;
    setLoading(true);
    eventsApi
      .list({
        search: debouncedSearch.trim() || undefined,
        status: 'Approved',
        drlCategoryId: drlCategoryId || undefined,
        facultyId: facultyId || undefined,
        fromDate: fromIso,
        toDate: toIso,
        page: viewMode === 'calendar' ? 1 : page,
        pageSize: viewMode === 'calendar' ? 60 : 9,
      })
      .then((res) => {
        if (!active) return;
        setEvents(res.items);
        setTotalCount(res.totalCount);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được danh sách sự kiện.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, drlCategoryId, facultyId, fromIso, toIso, page, viewMode]);

  const registrationByEventId = useMemo(() => {
    const map = new Map<string, RegistrationItem>();
    for (const r of myRegistrations) {
      if (r.status !== 'Cancelled') {
        map.set(r.eventId, r);
      }
    }
    return map;
  }, [myRegistrations]);

  const myUpcomingCount = useMemo(
    () => myRegistrations.filter((r) => r.status === 'Confirmed').length,
    [myRegistrations]
  );

  const calendarItems = useMemo<CalendarDisplayEvent[]>(() => {
    const confirmedRegs = myRegistrations.filter((r) => r.status === 'Confirmed');

    return events.map((ev) => {
      const reg = registrationByEventId.get(ev.id);
      const isRegistered = Boolean(reg);
      let conflictWith: RegistrationItem | undefined;

      if (!isRegistered && confirmedRegs.length > 0) {
        const evStart = new Date(ev.startTime).getTime();
        const evEnd = new Date(ev.endTime).getTime();
        conflictWith = confirmedRegs.find((r) => {
          const rStart = new Date(r.eventStartTime).getTime();
          const rEnd = new Date(r.eventEndTime).getTime();
          return rStart < evEnd && rEnd > evStart;
        });
      }

      return {
        id: ev.id,
        eventId: ev.id,
        title: ev.title,
        startTime: ev.startTime,
        endTime: ev.endTime,
        locationName: ev.locationName,
        facultyName: ev.facultyName,
        badgeText: isRegistered ? 'Đã đăng ký' : `+${ev.drlPoints} ĐRL`,
        tone: isRegistered ? 'registered' : conflictWith ? 'conflict' : 'default',
        conflictReason: conflictWith ? `Trùng giờ với "${conflictWith.eventTitle}"` : undefined,
      };
    });
  }, [events, myRegistrations, registrationByEventId]);

  const categoryOptions = useMemo(
    () =>
      categories.map((c) => ({
        value: c.id,
        label: `${c.code} — ${c.name}`,
      })),
    [categories]
  );

  const facultyOptions = useMemo(
    () =>
      faculties.map((f) => ({
        value: f.id,
        label: f.name,
      })),
    [faculties]
  );

  function handleSearchChange(val: string) {
    setSearch(val);
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (val.trim()) {
      nextParams.set('q', val);
    } else {
      nextParams.delete('q');
    }
    setSearchParams(nextParams, { replace: true });
  }

  function resetAllFilters() {
    setSearch('');
    setDrlCategoryId(undefined);
    setFacultyId(undefined);
    setDateRange(null);
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('q');
    setSearchParams(nextParams, { replace: true });
  }

  const hasActiveFilters = Boolean(search || drlCategoryId || facultyId || fromIso || toIso);

  const tableColumns: TableColumnsType<EventSummary> = [
    {
      title: 'Sự kiện',
      dataIndex: 'title',
      key: 'title',
      render: (_, ev) => (
        <div className="min-w-[220px] space-y-0.5">
          <Link
            to={`/events/${ev.id}`}
            className="font-semibold no-underline hover:underline"
            style={{ color: token.colorText }}
          >
            {ev.title}
          </Link>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Link
              to={`/faculties/${ev.facultyId}`}
              style={{ color: token.colorPrimary }}
            >
              {ev.facultyName}
            </Link>
            <Text type="secondary">·</Text>
            <Text type="secondary">{ev.drlCategoryName}</Text>
          </div>
        </div>
      ),
    },
    {
      title: 'Thời gian & Địa điểm',
      key: 'schedule',
      width: 260,
      render: (_, ev) => (
        <div className="space-y-0.5 text-xs">
          <div className="tabular-nums font-medium">{formatDateTime(ev.startTime)}</div>
          <Text type="secondary" ellipsis style={{ display: 'block', maxWidth: 240, fontSize: 12 }}>
            {ev.locationName}
          </Text>
        </div>
      ),
    },
    {
      title: 'Điểm ĐRL',
      dataIndex: 'drlPoints',
      key: 'drlPoints',
      width: 110,
      align: 'center',
      render: (pts: number, ev) => (
        <Space direction="vertical" size={2} align="center">
          <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
            +{pts} ĐRL
          </Tag>
          {ev.requireCheckOut ? (
            <Text type="secondary" style={{ fontSize: 11 }}>
              2 lượt
            </Text>
          ) : null}
        </Space>
      ),
    },
    {
      title: 'Sức chứa',
      key: 'capacity',
      width: 150,
      render: (_, ev) => {
        const pct = Math.min(100, Math.round((ev.registeredCount / Math.max(1, ev.maxCapacity)) * 100));
        const isFull = ev.availableSlots <= 0;
        return (
          <div className="space-y-1">
            <div className="flex justify-between text-xs tabular-nums">
              <span>
                {ev.registeredCount}/{ev.maxCapacity}
              </span>
              <Text type={isFull ? 'danger' : 'success'} style={{ fontSize: 11.5 }}>
                {isFull ? 'Hết chỗ' : `Còn ${ev.availableSlots}`}
              </Text>
            </div>
            <Progress
              percent={pct}
              size="small"
              showInfo={false}
              strokeColor={isFull ? token.colorWarning : token.colorPrimary}
            />
          </div>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 140,
      align: 'right',
      render: (_, ev) => {
        const myReg = registrationByEventId.get(ev.id);
        const isFull = ev.availableSlots <= 0;
        if (isStudent && myReg) {
          return (
            <Link to={`/events/${ev.id}`}>
              <Button size="small" icon={<QrcodeOutlined aria-hidden="true" />}>
                {myReg.status === 'Confirmed' ? 'Xem vé QR' : 'Đã đăng ký'}
              </Button>
            </Link>
          );
        }
        return (
          <Link to={`/events/${ev.id}`}>
            <Button type={isFull ? 'default' : 'primary'} size="small">
              {isStudent ? (isFull ? 'Chờ chỗ' : 'Đăng ký') : 'Chi tiết'}
            </Button>
          </Link>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Staff Context Banner */}
      {isStaffManager ? (
        <Alert
          type="info"
          banner
          showIcon
          message="Bạn đang xem giao diện Cổng Sinh viên (chế độ xem trước các sự kiện đã công bố)."
          action={
            <Link to={manageEventsUrl}>
              <Button size="small" type="primary" ghost>
                Quản lý sự kiện
              </Button>
            </Link>
          }
          style={{ borderRadius: token.borderRadius }}
        />
      ) : null}

      {/* Standardized Page Header */}
      <DnuPageHeader
        title="Khám phá sự kiện sinh viên DNU"
        subtitle="Tra cứu lịch hoạt động học thuật, kỹ năng, cộng đồng cấp Trường / Khoa và tích lũy Điểm rèn luyện học kỳ."
        extra={
          isStudent ? (
            <Link to="/student/checkin">
              <Button type="primary" icon={<QrcodeOutlined aria-hidden="true" />}>
                Quét QR Hội trường
              </Button>
            </Link>
          ) : undefined
        }
      />

      {/* 4 Flat Bordered Stat Cards */}
      <Row gutter={[14, 14]}>
        <Col xs={12} lg={6}>
          <Card size="small" styles={{ body: { padding: '14px 16px' } }}>
            <Statistic
              title="Sự kiện đang mở"
              value={openEventCount ?? totalCount}
              valueStyle={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            />
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card size="small" styles={{ body: { padding: '14px 16px' } }}>
            {isStudent ? (
              <Statistic
                title="ĐRL tích lũy HK"
                value={studentDrlPoints ?? 0}
                suffix="điểm"
                valueStyle={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: token.colorPrimary,
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            ) : (
              <Statistic
                title="Tiêu chí ĐRL"
                value={categories.length}
                valueStyle={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              />
            )}
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          {isStudent ? (
            <Link to="/student/registrations" className="block no-underline">
              <Card
                size="small"
                hoverable
                styles={{ body: { padding: '14px 16px' } }}
              >
                <div className="flex items-end justify-between gap-2">
                  <Statistic
                    title="Vé sắp tham dự"
                    value={myUpcomingCount}
                    valueStyle={{
                      fontSize: 22,
                      fontWeight: 700,
                      color: token.colorSuccess,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  />
                  <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                    Mở vé
                  </Tag>
                </div>
              </Card>
            </Link>
          ) : (
            <Card size="small" styles={{ body: { padding: '14px 16px' } }}>
              <Statistic
                title="Hiển thị trang này"
                value={events.length}
                valueStyle={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              />
            </Card>
          )}
        </Col>
        <Col xs={12} lg={6}>
          <Card size="small" styles={{ body: { padding: '14px 16px' } }}>
            <Statistic
              title="Khoa / Đơn vị"
              value={faculties.length}
              valueStyle={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Personalized DRL Recommendations (Student only) */}
      {isStudent ? <RecommendedEventsSection limit={2} /> : null}

      {/* Single Balanced Horizontal Filter & View Mode Toolbar */}
      <Card size="small" styles={{ body: { padding: '12px 14px' } }}>
        <div className="flex flex-wrap items-center gap-2.5">
          <Input.Search
            allowClear
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            onSearch={(val) => handleSearchChange(val)}
            placeholder="Tìm theo tên sự kiện, địa điểm, đơn vị..."
            aria-label="Tìm theo tên sự kiện, địa điểm, đơn vị"
            style={{ flex: '1 1 240px', minWidth: 210 }}
          />

          <Select
            allowClear
            style={{ width: 165 }}
            placeholder="Tiêu chí ĐRL"
            value={drlCategoryId}
            onChange={(val) => {
              setDrlCategoryId(val);
              setPage(1);
            }}
            options={categoryOptions}
          />

          <Select
            showSearch
            allowClear
            optionFilterProp="label"
            style={{ width: 190 }}
            placeholder="Khoa / Đơn vị"
            value={facultyId}
            onChange={(val) => {
              setFacultyId(val);
              setPage(1);
            }}
            options={facultyOptions}
          />

          <RangePicker
            format="DD/MM/YYYY"
            value={dateRange}
            placeholder={['Từ ngày', 'Đến ngày']}
            onChange={(vals) => {
              setDateRange(vals);
              setPage(1);
            }}
            style={{ width: 225 }}
          />

          {hasActiveFilters ? (
            <Button type="link" size="small" onClick={resetAllFilters} style={{ paddingInline: 6 }}>
              Xóa lọc
            </Button>
          ) : null}

          <div className="ml-auto">
            <Segmented<EventViewMode>
              value={viewMode}
              onChange={(val) => setViewMode(val)}
              options={[
                {
                  value: 'grid',
                  label: 'Dạng Lưới',
                  icon: <AppstoreOutlined aria-hidden="true" />,
                },
                {
                  value: 'table',
                  label: 'Dạng Bảng',
                  icon: <TableOutlined aria-hidden="true" />,
                },
                {
                  value: 'calendar',
                  label: 'Lịch tháng',
                  icon: <ScheduleOutlined aria-hidden="true" />,
                },
              ]}
            />
          </div>
        </div>
      </Card>

      {/* Error State */}
      {!loading && error ? (
        <Alert type="warning" showIcon message="Không tải được danh sách sự kiện" description={error} />
      ) : null}

      {/* Loading State for Grid / Calendar */}
      {loading && viewMode !== 'table' ? (
        <Row gutter={[16, 16]}>
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <Col key={idx} xs={24} md={12} xl={8}>
              <Card>
                <Skeleton active paragraph={{ rows: 3 }} />
              </Card>
            </Col>
          ))}
        </Row>
      ) : null}

      {/* Empty State */}
      {!loading && !error && viewMode !== 'calendar' && events.length === 0 ? (
        <Card>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Không tìm thấy sự kiện nào phù hợp với bộ lọc hiện tại."
          >
            {hasActiveFilters ? (
              <Button type="primary" onClick={resetAllFilters}>
                Hiển thị tất cả sự kiện
              </Button>
            ) : null}
          </Empty>
        </Card>
      ) : null}

      {/* Calendar View */}
      {!loading && !error && viewMode === 'calendar' ? (
        <EventCalendar
          events={calendarItems}
          onEventClick={(eventId) => navigate(`/events/${eventId}`)}
          showLegend={isStudent}
        />
      ) : null}

      {/* Grid View */}
      {!loading && !error && viewMode === 'grid' && events.length > 0 ? (
        <Row gutter={[20, 20]}>
          {events.map((ev) => {
            const fillPercent = Math.min(
              100,
              Math.round((ev.registeredCount / Math.max(1, ev.maxCapacity)) * 100)
            );
            const isFull = ev.availableSlots <= 0;
            const hasVipSeats = (ev.vipCapacity ?? 0) > 0;
            const myReg = registrationByEventId.get(ev.id);

            return (
              <Col key={ev.id} xs={24} md={12} xl={8}>
                <Card
                  hoverable
                  style={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }}
                  styles={{
                    body: {
                      padding: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      flex: 1,
                    },
                  }}
                  cover={
                    <Link
                      to={`/events/${ev.id}`}
                      className="relative block aspect-video w-full overflow-hidden"
                      style={{ background: token.colorBgLayout }}
                    >
                      <EventCover
                        posterUrl={ev.posterUrl}
                        title={ev.title}
                        drlCategoryName={ev.drlCategoryName}
                        facultyName={ev.facultyName}
                      />
                      <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                        {hasVipSeats ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#D97706] px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
                            <CrownOutlined aria-hidden="true" />
                            ★ VIP
                          </span>
                        ) : null}
                        <span className="inline-flex items-center rounded-md bg-[#F36F21] px-2 py-0.5 text-[11.5px] font-bold text-white shadow-sm tabular-nums">
                          +{ev.drlPoints} ĐRL
                        </span>
                      </div>
                    </Link>
                  }
                >
                  {/* Card Body: Date -> Title -> Unit & Location -> Progress */}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-[#D8530A] dark:text-[#FF944D]">
                        <CalendarOutlined aria-hidden="true" />
                        {formatDateTime(ev.startTime)}
                      </span>
                      {ev.requireCheckOut ? (
                        <Tag bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                          2 lượt
                        </Tag>
                      ) : null}
                    </div>

                    <Link
                      to={`/events/${ev.id}`}
                      className="line-clamp-2 min-h-[44px] text-[15.5px] font-bold leading-snug no-underline hover:underline"
                      style={{ color: token.colorText }}
                    >
                      {ev.title}
                    </Link>

                    <div className="mt-2.5 space-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5 truncate">
                        <BankOutlined
                          aria-hidden="true"
                          style={{ color: token.colorTextTertiary, flexShrink: 0 }}
                        />
                        <Link
                          to={`/faculties/${ev.facultyId}`}
                          className="truncate font-medium no-underline hover:underline"
                          style={{ color: token.colorTextSecondary }}
                        >
                          {ev.facultyName}
                        </Link>
                      </div>
                      <div
                        className="flex items-center gap-1.5 truncate"
                        style={{ color: token.colorTextSecondary }}
                      >
                        <EnvironmentOutlined
                          aria-hidden="true"
                          style={{ color: token.colorTextTertiary, flexShrink: 0 }}
                        />
                        <span className="truncate">{ev.locationName}</span>
                      </div>
                    </div>

                    <div className="mt-auto pt-4">
                      <div className="mb-1 flex items-center justify-between text-xs tabular-nums">
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          <TeamOutlined aria-hidden="true" /> {ev.registeredCount}/{ev.maxCapacity} chỗ
                        </Text>
                        <Text
                          type={isFull ? 'secondary' : 'success'}
                          strong
                          style={{ fontSize: 12 }}
                        >
                          {isFull ? 'Đã đầy' : `Còn ${ev.availableSlots} chỗ`}
                        </Text>
                      </div>
                      <Progress
                        percent={fillPercent}
                        size="small"
                        showInfo={false}
                        strokeColor={isFull ? token.colorWarning : token.colorPrimary}
                      />
                    </div>
                  </div>

                  {/* Separated Action Footer */}
                  <div
                    className="px-4 py-3"
                    style={{
                      borderTop: `1px solid ${token.colorBorderSecondary}`,
                      background: token.colorBgLayout,
                    }}
                  >
                    {isStudent ? (
                      myReg ? (
                        <Link to={`/events/${ev.id}`} className="block">
                          <Button block size="middle" icon={<QrcodeOutlined aria-hidden="true" />}>
                            {myReg.status === 'Confirmed' ? 'Xem vé QR' : 'Đã đăng ký'}
                          </Button>
                        </Link>
                      ) : (
                        <Link to={`/events/${ev.id}`} className="block">
                          <Button type={isFull ? 'default' : 'primary'} size="middle" block>
                            {isFull ? 'Vào danh sách chờ' : 'Đăng ký ngay'}
                          </Button>
                        </Link>
                      )
                    ) : (
                      <Link to={`/events/${ev.id}`} className="block">
                        <Button type="primary" size="middle" block>
                          Chi tiết sự kiện
                        </Button>
                      </Link>
                    )}
                  </div>
                </Card>
              </Col>
            );
          })}
        </Row>
      ) : null}

      {/* Table View */}
      {!error && viewMode === 'table' && (loading || events.length > 0) ? (
        <Card styles={{ body: { padding: 0 } }}>
          <Table<EventSummary>
            rowKey="id"
            loading={loading}
            columns={tableColumns}
            dataSource={events}
            pagination={false}
            scroll={{ x: 960 }}
            size="middle"
          />
        </Card>
      ) : null}

      {/* Ant Design Pagination */}
      {!loading && !error && viewMode !== 'calendar' && totalCount > 9 ? (
        <div className="flex justify-center pt-2">
          <Pagination
            current={page}
            total={totalCount}
            pageSize={9}
            showSizeChanger={false}
            showTotal={(total, range) => `${range[0]}–${range[1]} / ${total} sự kiện`}
            onChange={(nextPage) => setPage(nextPage)}
          />
        </div>
      ) : null}
    </div>
  );
}
