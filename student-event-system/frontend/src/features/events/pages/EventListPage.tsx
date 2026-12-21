import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  MapPin,
  Monitor,
  QrCode,
  Search,
  Star,
  Sunrise,
  Ticket,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { CalendarDisplayEvent, EventCalendar } from '@/components/ui/EventCalendar';
import { EventCover } from '@/components/ui/EventCover';
import { SkeletonCardGrid } from '@/components/ui/Skeleton';
import { eventsApi } from '@/features/events/api';
import { RecommendedEventsSection } from '@/features/events/components/RecommendedEventsSection';
import { DrlCategoryItem, EventSummary, FacultyCatalogItem } from '@/features/events/types';
import { registrationsApi } from '@/features/registrations/api';
import { RegistrationItem } from '@/features/registrations/types';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatDate';
import { useDebounce } from '@/utils/useDebounce';

type DatePreset = 'all' | 'next7' | 'thisMonth' | 'custom';
type EventViewMode = 'grid' | 'list' | 'calendar';

function getTimeGreetingPrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Chào buổi sáng';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function getDisplayGivenName(fullName?: string | null): string {
  if (!fullName) return 'bạn';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length >= 3) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1] || fullName;
}

function toIsoDateOnly(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildPageNumbers(current: number, total: number): number[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const start = Math.max(1, Math.min(current - 2, total - 4));
  return Array.from({ length: 5 }, (_, i) => start + i);
}

export function EventListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);

  const role = user?.role ?? 'Student';
  const isStudent = role === 'Student';
  const isAdmin = role === 'Admin';
  const isEventManager = role === 'EventManager';
  const isScanner = role === 'TicketScanner';
  const isStaffManager = isAdmin || isEventManager;
  const manageEventsUrl = isAdmin ? '/admin/events' : '/manager/events';

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [myRegistrations, setMyRegistrations] = useState<RegistrationItem[]>([]);
  const [viewMode, setViewMode] = useState<EventViewMode>('grid');
  const [categories, setCategories] = useState<DrlCategoryItem[]>([]);
  const [faculties, setFaculties] = useState<FacultyCatalogItem[]>([]);

  const [allApprovedStats, setAllApprovedStats] = useState<{
    openCount: number;
    totalDrl: number;
    totalSeatsRegistered: number;
  } | null>(null);

  // Filters
  const urlSearchQuery = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(urlSearchQuery);
  const debouncedSearch = useDebounce(search, 300);
  const [drlCategoryId, setDrlCategoryId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [datePopoverOpen, setDatePopoverOpen] = useState(false);
  const datePopoverRef = useRef<HTMLDivElement>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearch(urlSearchQuery);
    setPage(1);
  }, [urlSearchQuery]);

  useEffect(() => {
    if (!datePopoverOpen) return;
    function handleOutside(e: MouseEvent) {
      if (datePopoverRef.current && !datePopoverRef.current.contains(e.target as Node)) {
        setDatePopoverOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDatePopoverOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [datePopoverOpen]);

  useEffect(() => {
    let active = true;
    Promise.all([
      eventsApi.listDrlCategories(),
      eventsApi.listFaculties(),
      eventsApi.list({ status: 'Approved', page: 1, pageSize: 100 }),
    ])
      .then(([cats, facs, approvedRes]) => {
        if (!active) return;
        setCategories(cats);
        setFaculties(facs);
        const items = approvedRes.items;
        setAllApprovedStats({
          openCount: approvedRes.totalCount,
          totalDrl: items.reduce((sum, ev) => sum + ev.drlPoints, 0),
          totalSeatsRegistered: items.reduce((sum, ev) => sum + ev.registeredCount, 0),
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isStudent) {
      registrationsApi
        .getMyRegistrations()
        .then(setMyRegistrations)
        .catch(() => {});
    } else {
      setMyRegistrations([]);
    }
  }, [isStudent]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    eventsApi
      .list({
        search: debouncedSearch.trim() || undefined,
        status: 'Approved',
        drlCategoryId: drlCategoryId || undefined,
        facultyId: facultyId || undefined,
        fromDate: fromDate ? new Date(`${fromDate}T00:00:00`).toISOString() : undefined,
        toDate: toDate ? new Date(`${toDate}T23:59:59`).toISOString() : undefined,
        page: viewMode === 'calendar' ? 1 : page,
        pageSize: viewMode === 'calendar' ? 60 : 9,
      })
      .then((res) => {
        if (!active) return;
        setEvents(res.items);
        setTotalCount(res.totalCount);
        setTotalPages(Math.max(1, res.totalPages));
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được sự kiện.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, drlCategoryId, facultyId, fromDate, toDate, page, viewMode]);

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

  const kpiStats = useMemo(() => {
    if (allApprovedStats) return allApprovedStats;
    return {
      openCount: totalCount,
      totalDrl: events.reduce((acc, ev) => acc + ev.drlPoints, 0),
      totalSeatsRegistered: events.reduce((acc, ev) => acc + ev.registeredCount, 0),
    };
  }, [allApprovedStats, totalCount, events]);

  function applyDatePreset(preset: DatePreset) {
    setDatePreset(preset);
    const today = new Date();
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
      setDatePopoverOpen(false);
    } else if (preset === 'next7') {
      const end = new Date(today);
      end.setDate(today.getDate() + 7);
      setFromDate(toIsoDateOnly(today));
      setToDate(toIsoDateOnly(end));
      setDatePopoverOpen(false);
    } else if (preset === 'thisMonth') {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      const last = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      setFromDate(toIsoDateOnly(first));
      setToDate(toIsoDateOnly(last));
      setDatePopoverOpen(false);
    }
    setPage(1);
  }

  function handleSearchInput(val: string) {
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
    setDrlCategoryId('');
    setFacultyId('');
    setDatePreset('all');
    setFromDate('');
    setToDate('');
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('q');
    setSearchParams(nextParams, { replace: true });
  }

  const dateFilterLabel =
    datePreset === 'next7'
      ? '7 ngày tới'
      : datePreset === 'thisMonth'
        ? 'Tháng này'
        : fromDate || toDate
          ? `${fromDate || '...'} – ${toDate || '...'}`
          : 'Thời gian';

  const hasActiveFilters = Boolean(search || drlCategoryId || facultyId || fromDate || toDate);
  const pageNumbers = buildPageNumbers(page, totalPages);

  // Role-adapted Greeting & Hero copy
  const greetingTitle = isAdmin
    ? 'Chào mừng trở lại, Quản trị viên!'
    : isEventManager || isScanner
      ? `Chào mừng trở lại, ${getDisplayGivenName(user?.fullName)}!`
      : `${getTimeGreetingPrefix()}, ${getDisplayGivenName(user?.fullName)}!`;

  const greetingSubtitle = isAdmin
    ? 'Cổng Quản trị Phòng Công tác Sinh viên · Đại học Đại Nam'
    : isEventManager
      ? `Chủ nhiệm Sự kiện${user?.facultyName ? ` · ${user.facultyName}` : ''} · Đại học Đại Nam`
      : isScanner
        ? 'Tổ Kiểm soát Vé & Điểm danh Hội trường · Đại học Đại Nam'
        : 'Cùng khám phá những sự kiện, hoạt động và cơ hội tích lũy Điểm rèn luyện tại DNU nhé!';

  const heroDescription = isAdmin
    ? 'Quản lý, phân công Chủ nhiệm sự kiện, phê duyệt và theo dõi toàn bộ hoạt động sinh viên của Trường Đại học Đại Nam.'
    : isEventManager
      ? 'Điều phối sự kiện được phân công, bố trí Người soát vé, chiếu mã QR động 30 giây và xuất báo cáo ĐRL.'
      : isScanner
        ? 'Kiểm tra thông tin sinh viên trên mã QR vé điện tử và xác nhận Check-in / Check-out nhanh chóng tại cổng hội trường.'
        : 'Đăng ký tham gia các sự kiện học thuật, kỹ năng, nghệ thuật, cộng đồng cấp Trường/Khoa và tích lũy điểm rèn luyện.';

  const heroCtaLabel = isAdmin
    ? 'Quản lý & Phân công SK'
    : isEventManager
      ? 'Sự kiện phụ trách'
      : isScanner
        ? 'Mở Trạm Soát Vé'
        : 'Khám phá ngay';

  function handleHeroCtaClick() {
    if (isAdmin) {
      navigate('/admin/events');
      return;
    }
    if (isEventManager) {
      navigate('/manager/events');
      return;
    }
    if (isScanner) {
      navigate('/scanner');
      return;
    }
    document.getElementById('explore-events')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="space-y-6">
      {/* Staff Context Banner when Admin / EventManager previews the Student Event Portal */}
      {isStaffManager && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FAD4B8] bg-[#FFF5EE] px-4 py-3 text-xs dark:border-[#F36F21]/30 dark:bg-[#F36F21]/12">
          <span className="inline-flex items-center gap-2 font-medium text-[#93360C] dark:text-[#FFD0AD]">
            <Monitor className="h-4 w-4 shrink-0 text-[#F36F21]" aria-hidden="true" />
            <span>
              Bạn đang xem giao diện <strong>Cổng Sinh viên</strong> (chế độ xem trước các sự kiện đã công khai).
            </span>
          </span>
          <Link
            to={manageEventsUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F36F21]/40 bg-white px-3.5 py-1.5 text-xs font-bold text-[#E05A10] transition-colors hover:bg-[#FDEEE3] dark:border-[#F36F21]/40 dark:bg-[#1B1917] dark:text-[#FF944D] dark:hover:bg-[#272320]"
          >
            <span>Quản lý sự kiện</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* 1. Role Greeting Block */}
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100/80 text-amber-500 dark:bg-amber-500/15 dark:text-amber-400"
        >
          <Sunrise className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-[#181512] dark:text-[#FAF6F3] sm:text-2xl">
            {greetingTitle}
          </h1>
          <p className="mt-0.5 text-sm text-[#6B615A] dark:text-[#A89E96]">{greetingSubtitle}</p>
        </div>
      </div>

      {/* 2. Split Editorial Hero Banner */}
      <section
        aria-label="Khám phá sự kiện sinh viên DNU"
        className="dnu-hero-surface relative overflow-hidden rounded-3xl border border-[#F3D8C5]/75 dark:border-[#3A281E]"
      >
        <div className="pointer-events-none relative h-52 w-full sm:h-60 md:absolute md:inset-y-0 md:right-0 md:h-full md:w-[54%]">
          <img
            src="/assets/dnu/real/dnu-students-hero-real.jpg"
            alt="Sinh viên Trường Đại học Đại Nam rạng rỡ trong màu áo cam truyền thống tại khuôn viên trường"
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover object-[28%_18%]"
          />
          <div aria-hidden="true" className="dnu-hero-image-fade absolute inset-0 hidden md:block" />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[var(--hero-bg-from)] to-transparent md:hidden"
          />
        </div>

        <div className="relative z-10 max-w-lg px-6 pb-7 pt-4 sm:px-9 md:py-9">
          <h2 className="text-[28px] font-extrabold leading-[1.16] tracking-tight text-[var(--hero-title)] sm:text-[34px]">
            Khám phá sự kiện
            <br />
            sinh viên DNU
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--hero-desc)]">
            {heroDescription}
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={handleHeroCtaClick}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F36F21] px-6 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_-6px_rgba(243,111,33,0.55)] transition-colors hover:bg-[#E05A10] active:bg-[#C74D0B]"
            >
              <span>{heroCtaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 3. 4 Independent Pastel KPI Stat Cards */}
      <section aria-label="Thống kê nhanh" className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-4">
        <div className="flex items-center gap-3.5 rounded-2xl border border-[#EFEAE4] bg-white px-4 py-4 shadow-card transition-colors dark:border-[#2B2623] dark:bg-[#1B1917]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDEEE3] text-[#F36F21] dark:bg-[#F36F21]/18 dark:text-[#FF944D]">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
              {kpiStats.openCount}
            </p>
            <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
              Sự kiện mở đăng ký
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-[#EFEAE4] bg-white px-4 py-4 shadow-card transition-colors dark:border-[#2B2623] dark:bg-[#1B1917]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/18 dark:text-emerald-400">
            <Star className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
              +{kpiStats.totalDrl}
            </p>
            <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
              Điểm rèn luyện
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-[#EFEAE4] bg-white px-4 py-4 shadow-card transition-colors dark:border-[#2B2623] dark:bg-[#1B1917]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-500/18 dark:text-purple-400">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
              {faculties.length}
            </p>
            <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
              Khoa / Đơn vị
            </p>
          </div>
        </div>

        {isStudent ? (
          <Link
            to="/student/registrations"
            className="flex items-center gap-3.5 rounded-2xl border border-[#EFEAE4] bg-white px-4 py-4 shadow-card transition-colors hover:border-[#F36F21]/40 dark:border-[#2B2623] dark:bg-[#1B1917] dark:hover:border-[#F36F21]/40"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/18 dark:text-sky-400">
              <Ticket className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
                {myUpcomingCount}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Vé sắp tới của tôi
              </p>
            </div>
          </Link>
        ) : (
          <div className="flex items-center gap-3.5 rounded-2xl border border-[#EFEAE4] bg-white px-4 py-4 shadow-card transition-colors dark:border-[#2B2623] dark:bg-[#1B1917]">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/18 dark:text-sky-400">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-none tabular-nums text-[#181512] dark:text-[#FAF6F3]">
                {kpiStats.totalSeatsRegistered}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                Lượt SV đăng ký
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 4. Personalized DRL Recommendations (Student Role Only) */}
      {isStudent && <RecommendedEventsSection limit={2} />}

      {/* 5. Explore Events Section */}
      <section id="explore-events" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#F36F21]" aria-hidden="true" />
            <h2 className="text-lg font-bold tracking-tight text-[#181512] dark:text-[#FAF6F3]">
              Khám phá sự kiện
            </h2>
          </div>
        </div>

        {/* Single-Row Flat Filter Toolbar */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8078] dark:text-[#8E847C]"
            />
            <input
              type="text"
              aria-label="Tìm theo tên sự kiện, địa điểm, khoa"
              value={search}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Tìm theo tên sự kiện, địa điểm, khoa..."
              className="h-10 w-full rounded-xl border border-[#EFEAE4] bg-white pl-10 pr-8 text-xs font-medium text-[#181512] placeholder:text-[#8A8078] shadow-card transition-colors focus:border-[#F36F21] focus:outline-none focus:ring-2 focus:ring-[#F36F21]/15 dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#FAF6F3] dark:placeholder:text-[#8E847C]"
            />
            {search && (
              <button
                type="button"
                onClick={() => handleSearchInput('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#8A8078] hover:text-[#181512] dark:text-[#8E847C] dark:hover:text-[#FAF6F3]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Category Select */}
            <div className="relative">
              <select
                aria-label="Lọc theo tiêu chí Điểm rèn luyện"
                value={drlCategoryId}
                onChange={(e) => {
                  setDrlCategoryId(e.target.value);
                  setPage(1);
                }}
                style={{ appearance: 'none', WebkitAppearance: 'none', MozAppearance: 'none' }}
                className="h-10 cursor-pointer appearance-none rounded-xl border border-[#EFEAE4] bg-white pl-3.5 pr-8 text-xs font-medium text-[#3F3832] shadow-card transition-colors focus:border-[#F36F21] focus:outline-none dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#E4DDD7]"
              >
                <option value="">Tất cả tiêu chí</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A8078] dark:text-[#8E847C]"
              />
            </div>

            {/* Faculty Select */}
            <div className="relative">
              <select
                aria-label="Lọc theo Khoa hoặc Đơn vị"
                value={facultyId}
                onChange={(e) => {
                  setFacultyId(e.target.value);
                  setPage(1);
                }}
                style={{ appearance: 'none', WebkitAppearance: 'none', MozAppearance: 'none' }}
                className="h-10 max-w-[205px] cursor-pointer appearance-none rounded-xl border border-[#EFEAE4] bg-white pl-3.5 pr-8 text-xs font-medium text-[#3F3832] shadow-card transition-colors focus:border-[#F36F21] focus:outline-none dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#E4DDD7]"
              >
                <option value="">Tất cả Khoa / Đơn vị</option>
                {faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A8078] dark:text-[#8E847C]"
              />
            </div>

            {/* Date Filter Popover */}
            <div ref={datePopoverRef} className="relative">
              <button
                type="button"
                onClick={() => setDatePopoverOpen((prev) => !prev)}
                aria-expanded={datePopoverOpen}
                aria-haspopup="dialog"
                className={cn(
                  'inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-medium shadow-card transition-colors',
                  fromDate || toDate
                    ? 'border-[#F36F21]/50 bg-[#FFF5EE] text-[#E05A10] dark:border-[#F36F21]/40 dark:bg-[#F36F21]/15 dark:text-[#FF944D]'
                    : 'border-[#EFEAE4] bg-white text-[#3F3832] hover:bg-[#FAF7F4] dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#E4DDD7] dark:hover:bg-[#221F1C]'
                )}
              >
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{dateFilterLabel}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
              </button>

              {datePopoverOpen && (
                <div
                  role="dialog"
                  aria-label="Lọc sự kiện theo thời gian"
                  className="absolute right-0 top-12 z-40 w-72 space-y-3 rounded-2xl border border-[#EFEAE4] bg-white p-4 shadow-xl dark:border-[#2B2623] dark:bg-[#1B1917]"
                >
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { key: 'all', label: 'Tất cả' },
                        { key: 'next7', label: '7 ngày tới' },
                        { key: 'thisMonth', label: 'Tháng này' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => applyDatePreset(opt.key)}
                        className={cn(
                          'cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
                          datePreset === opt.key
                            ? 'bg-[#FDEEE3] text-[#E05A10] dark:bg-[#F36F21]/20 dark:text-[#FF944D]'
                            : 'bg-[#F7F4F0] text-[#5C534D] hover:bg-[#EFEAE4] dark:bg-[#211E1B] dark:text-[#C7BEB6] dark:hover:bg-[#2A2622]'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#7A7068] dark:text-[#9C9289]">
                        Từ ngày
                      </label>
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => {
                          setDatePreset('custom');
                          setFromDate(e.target.value);
                          setPage(1);
                        }}
                        className="w-full rounded-lg border border-[#E2DAD1] bg-white px-2 py-1.5 text-xs text-[#181512] focus:border-[#F36F21] focus:outline-none dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#7A7068] dark:text-[#9C9289]">
                        Đến ngày
                      </label>
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => {
                          setDatePreset('custom');
                          setToDate(e.target.value);
                          setPage(1);
                        }}
                        className="w-full rounded-lg border border-[#E2DAD1] bg-white px-2 py-1.5 text-xs text-[#181512] focus:border-[#F36F21] focus:outline-none dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => applyDatePreset('all')}
                      className="cursor-pointer text-xs font-medium text-[#7A7068] hover:text-[#181512] dark:text-[#9C9289] dark:hover:text-[#FAF6F3]"
                    >
                      Đặt lại
                    </button>
                    <button
                      type="button"
                      onClick={() => setDatePopoverOpen(false)}
                      className="cursor-pointer rounded-lg bg-[#F36F21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E05A10]"
                    >
                      Áp dụng
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* View Switcher */}
            <div
              role="group"
              aria-label="Chế độ hiển thị sự kiện"
              className="inline-flex h-10 items-center rounded-xl border border-[#EFEAE4] bg-white p-1 shadow-card dark:border-[#2B2623] dark:bg-[#1B1917]"
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Hiển thị dạng lưới 3 cột"
                aria-pressed={viewMode === 'grid'}
                title="Lưới 3 cột"
                className={cn(
                  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors',
                  viewMode === 'grid'
                    ? 'bg-[#FDEEE3] text-[#E05A10] dark:bg-[#F36F21]/20 dark:text-[#FF944D]'
                    : 'text-[#7A7068] hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#9C9289] dark:hover:bg-[#221F1C]'
                )}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="Hiển thị dạng danh sách"
                aria-pressed={viewMode === 'list'}
                title="Danh sách"
                className={cn(
                  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors',
                  viewMode === 'list'
                    ? 'bg-[#FDEEE3] text-[#E05A10] dark:bg-[#F36F21]/20 dark:text-[#FF944D]'
                    : 'text-[#7A7068] hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#9C9289] dark:hover:bg-[#221F1C]'
                )}
              >
                <List className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                aria-label="Hiển thị dạng lịch tháng"
                aria-pressed={viewMode === 'calendar'}
                title="Lịch tháng"
                className={cn(
                  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors',
                  viewMode === 'calendar'
                    ? 'bg-[#FDEEE3] text-[#E05A10] dark:bg-[#F36F21]/20 dark:text-[#FF944D]'
                    : 'text-[#7A7068] hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#9C9289] dark:hover:bg-[#221F1C]'
                )}
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between text-xs text-[#7A7068] dark:text-[#9C9289]">
            <span>Tìm thấy {totalCount} sự kiện phù hợp</span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="cursor-pointer font-semibold text-[#E05A10] hover:underline dark:text-[#FF944D]"
            >
              Xóa tất cả bộ lọc
            </button>
          </div>
        )}

        {loading && <SkeletonCardGrid count={6} />}

        {!loading && error && (
          <Card className="border-amber-200 bg-amber-50 text-sm text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
            {error}
          </Card>
        )}

        {!loading && !error && events.length === 0 && (
          <Card className="py-12 text-center">
            <CalendarDays
              className="mx-auto mb-2.5 h-8 w-8 text-[#B5AAA0] dark:text-[#5C534D]"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-[#5C534D] dark:text-[#C7BEB6]">
              Không tìm thấy sự kiện nào phù hợp với bộ lọc hiện tại.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-3 inline-flex cursor-pointer items-center rounded-full bg-[#FDEEE3] px-4 py-1.5 text-xs font-semibold text-[#E05A10] hover:bg-[#FADCC6] dark:bg-[#F36F21]/18 dark:text-[#FF944D]"
              >
                Hiển thị tất cả sự kiện
              </button>
            )}
          </Card>
        )}

        {/* Calendar View */}
        {!loading && !error && viewMode === 'calendar' && (
          <EventCalendar
            events={calendarItems}
            onEventClick={(eventId) => navigate(`/events/${eventId}`)}
            showLegend={isStudent}
          />
        )}

        {/* Grid View (3-Column Editorial Cards) */}
        {!loading && !error && viewMode === 'grid' && events.length > 0 && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {events.map((ev) => {
              const fillPercent = Math.min(
                100,
                Math.round((ev.registeredCount / Math.max(1, ev.maxCapacity)) * 100)
              );
              const isFull = ev.availableSlots <= 0;
              const myReg = registrationByEventId.get(ev.id);

              return (
                <article
                  key={ev.id}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#EFEAE4] bg-white shadow-card transition-all duration-200 hover:border-[#E2D6CA] hover:shadow-md dark:border-[#2B2623] dark:bg-[#1B1917] dark:hover:border-[#3A322C] dark:hover:bg-[#221F1C]"
                >
                  <Link
                    to={`/events/${ev.id}`}
                    className="relative block aspect-[16/10] w-full overflow-hidden bg-[#F3EFEA] dark:bg-[#272320]"
                  >
                    <EventCover
                      posterUrl={ev.posterUrl}
                      title={ev.title}
                      drlCategoryName={ev.drlCategoryName}
                      facultyName={ev.facultyName}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5">
                      <span className="inline-flex items-center rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#181512] shadow-sm backdrop-blur-sm dark:bg-[#161412]/90 dark:text-[#FAF6F3]">
                        +{ev.drlPoints} ĐRL
                      </span>
                      {ev.requireCheckOut && (
                        <span className="inline-flex items-center rounded-full bg-[#181512]/75 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                          Check-in & Out
                        </span>
                      )}
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col p-4">
                    <Link
                      to={`/faculties/${ev.facultyId}`}
                      className="truncate text-[11px] font-semibold text-[#D8530A] hover:underline dark:text-[#FF944D]"
                    >
                      {ev.facultyName}
                    </Link>

                    <Link to={`/events/${ev.id}`} className="mt-1 block">
                      <h3 className="line-clamp-2 min-h-[2.6rem] text-[15px] font-bold leading-snug text-[#181512] transition-colors group-hover:text-[#E05A10] dark:text-[#FAF6F3] dark:group-hover:text-[#FF944D]">
                        {ev.title}
                      </h3>
                    </Link>

                    <div className="mt-2.5 space-y-1.5 text-xs text-[#6B615A] dark:text-[#A89E96]">
                      <p className="flex items-center gap-1.5">
                        <Calendar
                          className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]"
                          aria-hidden="true"
                        />
                        <span className="tabular-nums">{formatDateTime(ev.startTime)}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin
                          className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{ev.locationName}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <UserCheck
                          className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]"
                          aria-hidden="true"
                        />
                        <span className="truncate">Chủ nhiệm: {ev.managerName}</span>
                      </p>
                    </div>

                    {/* Capacity & Subtle Progress Bar */}
                    <div className="mt-auto pt-3.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 tabular-nums text-[#6B615A] dark:text-[#A89E96]">
                          <Users
                            className="h-3.5 w-3.5 text-[#8A8078] dark:text-[#8E847C]"
                            aria-hidden="true"
                          />
                          {ev.registeredCount}/{ev.maxCapacity} chỗ
                        </span>
                        <span
                          className={cn(
                            'font-semibold tabular-nums',
                            isFull
                              ? 'text-[#7A7068] dark:text-[#9C9289]'
                              : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          {isFull ? 'Đã hết chỗ' : `Còn ${ev.availableSlots} chỗ`}
                        </span>
                      </div>

                      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAE4] dark:bg-[#2B2623]">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            isFull ? 'bg-[#B5AAA0] dark:bg-[#5C534D]' : 'bg-emerald-500'
                          )}
                          style={{
                            width: `${isFull ? 100 : Math.max(fillPercent, 4)}%`,
                            minWidth: '8px',
                          }}
                        />
                      </div>

                      {/* Centered Bottom Pill CTA */}
                      <div className="mt-4 flex justify-center">
                        {isStudent ? (
                          myReg ? (
                            <Link
                              to={`/events/${ev.id}`}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#F36F21]/35 bg-[#FFF5EE] px-5 py-2 text-xs font-bold text-[#E05A10] transition-colors hover:bg-[#FDEEE3] dark:border-[#F36F21]/40 dark:bg-[#F36F21]/16 dark:text-[#FF944D] dark:hover:bg-[#F36F21]/25"
                            >
                              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {myReg.status === 'Confirmed' ? 'Xem vé QR' : 'Đã đăng ký'}
                              </span>
                            </Link>
                          ) : isFull ? (
                            <Link
                              to={`/events/${ev.id}`}
                              className="inline-flex items-center justify-center rounded-full px-5 py-2 text-xs font-semibold text-[#7A7068] transition-colors hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#9C9289] dark:hover:bg-[#272320] dark:hover:text-[#FAF6F3]"
                            >
                              Đã hết chỗ
                            </Link>
                          ) : (
                            <Link
                              to={`/events/${ev.id}`}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#F36F21] px-6 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#E05A10]"
                            >
                              <span>Đăng ký</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          )
                        ) : (
                          <Link
                            to={`/events/${ev.id}`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#F36F21] px-6 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#E05A10]"
                          >
                            <span>Xem chi tiết</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* List View */}
        {!loading && !error && viewMode === 'list' && events.length > 0 && (
          <div className="space-y-3">
            {events.map((ev) => {
              const isFull = ev.availableSlots <= 0;
              const myReg = registrationByEventId.get(ev.id);

              return (
                <article
                  key={ev.id}
                  className="group flex flex-col gap-4 rounded-2xl border border-[#EFEAE4] bg-white p-3.5 shadow-card transition-all hover:border-[#E2D6CA] hover:shadow-md dark:border-[#2B2623] dark:bg-[#1B1917] dark:hover:border-[#3A322C] dark:hover:bg-[#221F1C] sm:flex-row sm:items-center"
                >
                  <Link
                    to={`/events/${ev.id}`}
                    className="relative h-36 w-full shrink-0 overflow-hidden rounded-xl bg-[#F3EFEA] dark:bg-[#272320] sm:h-28 sm:w-44"
                  >
                    <EventCover
                      posterUrl={ev.posterUrl}
                      title={ev.title}
                      drlCategoryName={ev.drlCategoryName}
                      facultyName={ev.facultyName}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </Link>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#FDEEE3] px-2.5 py-0.5 text-[11px] font-bold text-[#E05A10] dark:bg-[#F36F21]/18 dark:text-[#FF944D]">
                        +{ev.drlPoints} ĐRL
                      </span>
                      <Link
                        to={`/faculties/${ev.facultyId}`}
                        className="truncate text-xs font-semibold text-[#7A7068] hover:text-[#E05A10] dark:text-[#9C9289] dark:hover:text-[#FF944D]"
                      >
                        {ev.facultyName}
                      </Link>
                    </div>

                    <Link to={`/events/${ev.id}`} className="block">
                      <h3 className="line-clamp-1 text-base font-bold text-[#181512] group-hover:text-[#E05A10] dark:text-[#FAF6F3] dark:group-hover:text-[#FF944D]">
                        {ev.title}
                      </h3>
                    </Link>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B615A] dark:text-[#A89E96]">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-[#8A8078]" aria-hidden="true" />
                        {formatDateTime(ev.startTime)}
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8A8078]" aria-hidden="true" />
                        {ev.locationName}
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#8A8078]" aria-hidden="true" />
                        {ev.managerName}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 font-semibold tabular-nums',
                          isFull
                            ? 'text-[#7A7068] dark:text-[#9C9289]'
                            : 'text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {ev.registeredCount}/{ev.maxCapacity} chỗ ({isFull ? 'Hết chỗ' : `Còn ${ev.availableSlots}`})
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center sm:justify-end">
                    <Link
                      to={`/events/${ev.id}`}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold transition-colors',
                        isStudent && myReg
                          ? 'border border-[#F36F21]/35 bg-[#FFF5EE] text-[#E05A10] hover:bg-[#FDEEE3] dark:bg-[#F36F21]/16 dark:text-[#FF944D]'
                          : isStudent && isFull
                            ? 'border border-[#EFEAE4] bg-[#FAF7F4] text-[#7A7068] dark:border-[#2B2623] dark:bg-[#211E1B] dark:text-[#9C9289]'
                            : 'bg-[#F36F21] text-white shadow-sm hover:bg-[#E05A10]'
                      )}
                    >
                      {isStudent ? (
                        myReg ? (
                          <>
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{myReg.status === 'Confirmed' ? 'Xem vé QR' : 'Đã đăng ký'}</span>
                          </>
                        ) : isFull ? (
                          <span>Đã hết chỗ</span>
                        ) : (
                          <>
                            <span>Đăng ký</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </>
                        )
                      ) : (
                        <>
                          <span>Xem chi tiết</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </>
                      )}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Rounded Numbered Pagination */}
        {!loading && !error && viewMode !== 'calendar' && events.length > 0 && (
          <nav
            aria-label="Phân trang danh sách sự kiện"
            className="flex items-center justify-center gap-1.5 pt-3"
          >
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Trang trước"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#EFEAE4] bg-white text-[#5C534D] transition-colors hover:bg-[#FAF7F4] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            {pageNumbers.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setPage(num)}
                aria-current={num === page ? 'page' : undefined}
                className={cn(
                  'inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums transition-colors',
                  num === page
                    ? 'bg-[#F36F21] text-white shadow-sm'
                    : 'border border-[#EFEAE4] bg-white text-[#5C534D] hover:bg-[#FAF7F4] dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C]'
                )}
              >
                {num}
              </button>
            ))}

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Trang sau"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#EFEAE4] bg-white text-[#5C534D] transition-colors hover:bg-[#FAF7F4] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}
