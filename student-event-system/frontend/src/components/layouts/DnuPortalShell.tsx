import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Award,
  BarChart2,
  Building2,
  CalendarDays,
  CalendarPlus,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Crown,
  ExternalLink,
  FileText,
  Home,
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  Monitor,
  QrCode,
  ScanLine,
  Search,
  ShieldCheck,
  Star,
  Ticket,
  User,
  Users,
  X,
} from 'lucide-react';
import { DnuBrandMark } from '@/components/ui/DnuBrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { authApi } from '@/features/auth/api';
import { eventPermissionsApi } from '@/features/event-permissions/api';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import {
  AuthUser,
  getRoleHomePath,
  getRoleProfilePath,
  useAuthStore,
  UserRole,
} from '@/store/authStore';
import { cn } from '@/utils/cn';

interface NavMenuItem {
  key: string;
  to: string;
  label: string;
  mobileLabel?: string;
  icon: typeof Home;
  external?: boolean;
  match?: (pathname: string) => boolean;
}

interface NavSection {
  key: string;
  title?: string;
  items: NavMenuItem[];
}

function getInitials(fullName?: string | null): string {
  if (!fullName) return 'DN';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function getRoleSubtitle(user: AuthUser | null, portalRole: UserRole): string {
  switch (portalRole) {
    case 'Admin':
      return 'Phòng CTSV';
    case 'EventManager':
      return user?.facultyName ? `Chủ nhiệm · ${user.facultyName}` : 'Chủ nhiệm Sự kiện';
    case 'TicketScanner':
      return 'Tổ Kiểm soát Vé';
    default:
      return 'Sinh viên DNU';
  }
}

function getBrandAccent(portalRole: UserRole): string {
  switch (portalRole) {
    case 'Admin':
      return 'Quản trị';
    case 'EventManager':
      return 'Chủ nhiệm';
    case 'TicketScanner':
      return 'Soát vé';
    default:
      return 'UniEvent';
  }
}

function buildNavSections(portalRole: UserRole): NavSection[] {
  if (portalRole === 'Student') {
    return [
      {
        key: 'student-main',
        items: [
          {
            key: 'explore',
            to: '/events',
            label: 'Khám phá sự kiện',
            mobileLabel: 'Sự kiện',
            icon: CalendarDays,
            match: (p) =>
              p === '/events' || p.startsWith('/events/') || p.startsWith('/faculties/'),
          },
          {
            key: 'registrations',
            to: '/student/registrations',
            label: 'Vé của tôi',
            mobileLabel: 'Vé',
            icon: Ticket,
            match: (p) => p.startsWith('/student/registrations'),
          },
          {
            key: 'checkin',
            to: '/student/checkin',
            label: 'Quét QR Hội trường',
            mobileLabel: 'Quét QR',
            icon: QrCode,
            match: (p) => p.startsWith('/student/checkin'),
          },
          {
            key: 'drl',
            to: '/student/drl',
            label: 'Điểm rèn luyện',
            mobileLabel: 'ĐRL',
            icon: Star,
            match: (p) => p.startsWith('/student/drl'),
          },
          {
            key: 'certificates',
            to: '/student/certificates',
            label: 'Chứng nhận',
            mobileLabel: 'Chứng nhận',
            icon: Award,
            match: (p) => p.startsWith('/student/certificates'),
          },
        ],
      },
    ];
  }

  if (portalRole === 'TicketScanner') {
    return [
      {
        key: 'scanner-main',
        items: [
          {
            key: 'scanner-desk',
            to: '/scanner',
            label: 'Trạm Soát Vé QR',
            mobileLabel: 'Soát vé',
            icon: ScanLine,
            match: (p) => p === '/scanner',
          },
          {
            key: 'scanner-events',
            to: '/scanner/events',
            label: 'Lịch trực soát vé',
            mobileLabel: 'Lịch trực',
            icon: CalendarDays,
            match: (p) => p.startsWith('/scanner/events'),
          },
        ],
      },
    ];
  }

  if (portalRole === 'EventManager') {
    return [
      {
        key: 'manager-ops',
        title: 'Điều hành sự kiện',
        items: [
          {
            key: 'manager-dashboard',
            to: '/manager',
            label: 'Tổng quan Chủ nhiệm',
            icon: LayoutGrid,
            match: (p) => p === '/manager',
          },
          {
            key: 'manager-events',
            to: '/manager/events',
            label: 'Sự kiện phụ trách',
            icon: CalendarPlus,
            match: (p) => p.startsWith('/manager/events'),
          },
          {
            key: 'manager-appeals',
            to: '/manager/appeals',
            label: 'Duyệt đơn xin vắng',
            icon: FileText,
            match: (p) => p.startsWith('/manager/appeals'),
          },
        ],
      },
      {
        key: 'manager-tools',
        title: 'Tác nghiệp & Cổng thông tin',
        items: [
          {
            key: 'manager-scan',
            to: '/manager/scan-ticket',
            label: 'Hỗ trợ Soát vé QR',
            icon: QrCode,
            match: (p) => p.startsWith('/manager/scan-ticket'),
          },
          {
            key: 'portal-events',
            to: '/events',
            label: 'Xem cổng Sinh viên',
            icon: Monitor,
            match: (p) => p.startsWith('/events') || p.startsWith('/faculties'),
          },
        ],
      },
    ];
  }

  // Admin (Phòng CTSV) — 3 distinct functional groups
  return [
    {
      key: 'admin-ops',
      title: 'Điều hành Sự kiện',
      items: [
        {
          key: 'admin-dashboard',
          to: '/admin',
          label: 'Tổng quan toàn trường',
          icon: Home,
          match: (p) => p === '/admin',
        },
        {
          key: 'admin-events',
          to: '/admin/events',
          label: 'Quản lý & Phân công SK',
          icon: CalendarDays,
          match: (p) => p.startsWith('/admin/events'),
        },
        {
          key: 'admin-approvals',
          to: '/admin/approvals',
          label: 'Phê duyệt đề xuất',
          icon: CheckSquare,
          match: (p) => p.startsWith('/admin/approvals'),
        },
        {
          key: 'admin-appeals',
          to: '/admin/appeals',
          label: 'Duyệt đơn xin vắng',
          icon: FileText,
          match: (p) => p.startsWith('/admin/appeals'),
        },
      ],
    },
    {
      key: 'admin-system',
      title: 'Quản trị Hệ thống',
      items: [
        {
          key: 'admin-master-data',
          to: '/admin/master-data',
          label: 'Danh mục & Học kỳ',
          icon: Layers,
          match: (p) => p.startsWith('/admin/master-data'),
        },
        {
          key: 'admin-users',
          to: '/admin/users',
          label: 'Tài khoản & Phân quyền',
          icon: Users,
          match: (p) => p.startsWith('/admin/users'),
        },
      ],
    },
    {
      key: 'admin-tools',
      title: 'Công cụ & Giám sát',
      items: [
        {
          key: 'admin-scan',
          to: '/admin/scan-ticket',
          label: 'Giám sát Trạm Soát vé',
          icon: QrCode,
          match: (p) => p.startsWith('/admin/scan-ticket'),
        },
        {
          key: 'portal-events',
          to: '/events',
          label: 'Xem cổng Sinh viên',
          icon: Monitor,
          match: (p) => p.startsWith('/events') || p.startsWith('/faculties'),
        },
        {
          key: 'hangfire',
          to: '/hangfire',
          label: 'Tác vụ chạy nền',
          icon: BarChart2,
          external: true,
        },
      ],
    },
  ];
}

function resolvePageHeading(
  pathname: string,
  portalRole: UserRole,
  navItems: NavMenuItem[]
): { title: string; icon: typeof Home } {
  if (pathname === '/events') {
    return portalRole === 'Student'
      ? { title: 'Khám phá sự kiện', icon: CalendarDays }
      : { title: 'Xem cổng Sinh viên', icon: Monitor };
  }
  if (pathname.startsWith('/events/')) {
    return { title: 'Chi tiết sự kiện', icon: CalendarDays };
  }
  if (pathname.startsWith('/faculties/')) {
    return { title: 'Hồ sơ Khoa / Đơn vị', icon: Building2 };
  }
  if (pathname.endsWith('/profile')) {
    return { title: 'Hồ sơ cá nhân', icon: User };
  }
  if (pathname.endsWith('/live-qr')) {
    return { title: 'Chiếu QR Hội trường', icon: QrCode };
  }
  if (pathname === '/scoped-events') {
    return { title: 'Sự kiện được phân quyền', icon: ShieldCheck };
  }
  if (pathname.startsWith('/scoped-events/scan-ticket')) {
    return { title: 'Trạm Soát Vé QR', icon: ScanLine };
  }
  if (pathname.endsWith('/manage') || (pathname.endsWith('/registrations') && !pathname.startsWith('/student/'))) {
    return { title: 'Trung tâm Điều hành Sự kiện', icon: Users };
  }

  const matched = navItems.find((item) => !item.external && item.match?.(pathname));
  if (matched) {
    return { title: matched.label, icon: matched.icon };
  }

  return {
    title: portalRole === 'Student' ? 'Khám phá sự kiện' : 'DNU UniEvent',
    icon: CalendarDays,
  };
}

interface UserAvatarProps {
  user: AuthUser | null;
  sizeClass?: string;
}

function UserAvatar({ user, sizeClass = 'h-9 w-9' }: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (user?.avatarUrl && !imgFailed) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.fullName}
        onError={() => setImgFailed(true)}
        className={cn(
          'shrink-0 rounded-full object-cover ring-1 ring-[#EFEAE4] dark:ring-[#38322D]',
          sizeClass
        )}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-[#FDEEE3] text-xs font-bold text-[#E05A10] ring-1 ring-[#FAD4B8]/80 dark:bg-[#F36F21]/20 dark:text-[#FF944D] dark:ring-[#F36F21]/30',
        sizeClass
      )}
    >
      {getInitials(user?.fullName)}
    </span>
  );
}

export function DnuPortalShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, refreshToken, logout } = useAuthStore();

  const portalRole: UserRole = user?.role ?? 'Student';
  const isStudent = portalRole === 'Student';
  const isScanner = portalRole === 'TicketScanner';
  const brandAccent = getBrandAccent(portalRole);
  const homePath = getRoleHomePath(portalRole);
  const profilePath = getRoleProfilePath(portalRole);
  const roleSubtitle = getRoleSubtitle(user, portalRole);

  const [hasScopedNav, setHasScopedNav] = useState(false);

  useEffect(() => {
    if (!user || (portalRole !== 'Student' && portalRole !== 'TicketScanner')) {
      setHasScopedNav(false);
      return;
    }

    let cancelled = false;
    eventPermissionsApi
      .getMyScopedEvents()
      .then((list) => {
        if (cancelled) return;
        if (portalRole === 'Student') {
          setHasScopedNav(list.length > 0);
        } else {
          // For TicketScanner, show extra workspace when granted permissions beyond basic OperateScanner
          setHasScopedNav(
            list.some((item) =>
              item.myEffectivePermissions.some((perm) => perm !== 'OperateScanner')
            )
          );
        }
      })
      .catch(() => {
        if (!cancelled) setHasScopedNav(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, portalRole]);

  const navSections = useMemo(() => {
    const base = buildNavSections(portalRole);
    if (!hasScopedNav) return base;
    return [
      ...base,
      {
        key: 'scoped-assignments',
        title: 'Nhiệm vụ được giao',
        items: [
          {
            key: 'scoped-events',
            to: '/scoped-events',
            label: 'Sự kiện được phân quyền',
            mobileLabel: 'Nhiệm vụ',
            icon: ShieldCheck,
            match: (p: string) => p.startsWith('/scoped-events'),
          },
        ],
      },
    ];
  }, [portalRole, hasScopedNav]);
  const flatNavItems = useMemo(() => navSections.flatMap((sec) => sec.items), [navSections]);
  const pageHeading = useMemo(
    () => resolvePageHeading(location.pathname, portalRole, flatNavItems),
    [location.pathname, portalRole, flatNavItems]
  );

  // Only show Quick Event Search on Event/Faculty Portal routes or Student pages without a local search bar
  const isEventPortalRoute =
    location.pathname.startsWith('/events') || location.pathname.startsWith('/faculties');
  const showTopSearch = !isScanner && (isEventPortalRoute || isStudent);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [topSearch, setTopSearch] = useState(() => searchParams.get('q') ?? '');
  const userMenuRef = useRef<HTMLDivElement>(null);

  const urlQuery = searchParams.get('q') ?? '';
  useEffect(() => {
    setTopSearch(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!userMenuOpen && !drawerOpen) return;

    function handleMouseDown(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
        setDrawerOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen, drawerOpen]);

  async function handleLogout() {
    setUserMenuOpen(false);
    setDrawerOpen(false);
    try {
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Clear local session even if server revocation fails
    } finally {
      logout();
    }
  }

  function handleTopSearchChange(nextValue: string) {
    setTopSearch(nextValue);
    if (location.pathname === '/events') {
      const nextParams = new URLSearchParams(searchParams);
      if (nextValue.trim()) {
        nextParams.set('q', nextValue);
      } else {
        nextParams.delete('q');
      }
      navigate({ pathname: '/events', search: nextParams.toString() }, { replace: true });
    }
  }

  function handleTopSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = topSearch.trim();
    const nextParams = new URLSearchParams();
    if (trimmed) {
      nextParams.set('q', trimmed);
    }
    navigate({ pathname: '/events', search: nextParams.toString() });
  }

  const PageIcon = pageHeading.icon;

  // Compact mobile bottom navigation: 5 tabs for Student, 2 tabs for TicketScanner (clean >=44px touch targets)
  const mobileBottomNav = isStudent || isScanner ? flatNavItems : [];

  const isProfileActive = location.pathname.endsWith('/profile');

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <Link to={homePath} className="flex items-center gap-3 focus-visible:rounded-xl">
          <DnuBrandMark size="sm" variant="orange" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-extrabold tracking-tight text-[#181512] dark:text-[#FAF6F3]">
              DNU <span className="text-[#F36F21]">{brandAccent}</span>
            </p>
            <p className="truncate text-[11px] font-medium text-[#7A7068] dark:text-[#9C9289]">
              Đại học Đại Nam
            </p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Đóng thanh điều hướng"
          className="rounded-lg p-1.5 text-[#7A7068] hover:bg-[#F3EFEA] hover:text-[#181512] dark:text-[#9C9289] dark:hover:bg-[#272320] lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Grouped Vertical Role Navigation */}
      <nav
        className="flex-1 space-y-4 overflow-y-auto px-3 py-2"
        aria-label={
          portalRole === 'Admin'
            ? 'Điều hướng quản trị Phòng CTSV'
            : portalRole === 'EventManager'
              ? 'Điều hướng Chủ nhiệm Sự kiện'
              : portalRole === 'TicketScanner'
                ? 'Điều hướng Người Soát Vé'
                : 'Điều hướng sinh viên'
        }
      >
        {navSections.map((section, sectionIndex) => (
          <div
            key={section.key}
            className={cn(
              sectionIndex > 0 && 'border-t border-[#EFEAE4]/80 pt-3 dark:border-[#26221F]'
            )}
          >
            {section.title && (
              <p className="mb-1.5 px-3.5 text-[11px] font-semibold tracking-wide text-[#8A8078] dark:text-[#8E847C]">
                {section.title}
              </p>
            )}

            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                if (item.external) {
                  return (
                    <a
                      key={item.key}
                      href={item.to}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[14px] font-medium text-[#3F3832] transition-colors hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#C7BEB6] dark:hover:bg-[#211E1B] dark:hover:text-[#FAF6F3]"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          className="h-[18px] w-[18px] shrink-0 text-[#5C534D] dark:text-[#9C9289]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0 text-[#8A8078] dark:text-[#8E847C]"
                        aria-hidden="true"
                      />
                    </a>
                  );
                }

                const isActive = Boolean(item.match?.(location.pathname));

                return (
                  <Link
                    key={item.key}
                    to={item.to}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] transition-colors',
                      isActive
                        ? 'bg-[#FDEEE3] font-semibold text-[#E05A10] dark:bg-[#F36F21]/[0.16] dark:text-[#FF944D]'
                        : 'font-medium text-[#3F3832] hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#C7BEB6] dark:hover:bg-[#211E1B] dark:hover:text-[#FAF6F3]'
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-[18px] w-[18px] shrink-0',
                        isActive
                          ? 'text-[#E05A10] dark:text-[#FF944D]'
                          : 'text-[#5C534D] dark:text-[#9C9289]'
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Profile Card + Separate Logout Button */}
      <div className="shrink-0 space-y-2.5 border-t border-[#EFEAE4]/80 p-3.5 dark:border-[#26221F]">
        <Link
          to={profilePath}
          aria-current={isProfileActive ? 'page' : undefined}
          className={cn(
            'block rounded-2xl border p-3 transition-colors',
            isProfileActive
              ? 'border-[#F36F21]/40 bg-[#FFF5EE] dark:border-[#F36F21]/40 dark:bg-[#F36F21]/14'
              : 'border-[#EFEAE4]/80 bg-[#F7F4F0] hover:bg-[#F1ECE6] dark:border-[#2B2623] dark:bg-[#211E1B] dark:hover:bg-[#282420]'
          )}
        >
          <div className="flex items-center gap-2.5">
            <UserAvatar user={user} sizeClass="h-9 w-9" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-bold leading-tight text-[#181512] dark:text-[#FAF6F3]">
                {user?.fullName || 'Người dùng DNU'}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-[#7A7068] dark:text-[#9C9289]">
                {roleSubtitle}
              </p>
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[#8A8078] dark:text-[#9C9289]"
              aria-hidden="true"
            />
          </div>

          {isStudent && (
            <div className="mt-2.5 flex items-center justify-center gap-1.5 rounded-xl bg-[#FEF3DC] px-2.5 py-1.5 text-[11px] font-bold text-[#B86E08] dark:bg-amber-500/15 dark:text-amber-300">
              <Crown
                className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500 dark:fill-amber-300 dark:text-amber-300"
                aria-hidden="true"
              />
              <span className="tabular-nums">{user?.reputationScore ?? 100}/100 điểm Uy tín</span>
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E7E0D8] bg-white px-3 py-2.5 text-[13px] font-semibold text-[#3F3832] transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#C7BEB6] dark:hover:border-rose-500/40 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        'flex min-h-screen bg-[#FAF7F4] text-[#181512] transition-colors dark:bg-[#11100E] dark:text-[#FAF6F3]',
        mobileBottomNav.length > 0 && 'pb-[72px] lg:pb-0'
      )}
    >
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden w-[256px] shrink-0 border-r border-[#EFEAE4] bg-white dark:border-[#26221F] dark:bg-[#161412] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#11100E]/55 backdrop-blur-[2px] lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Thanh điều hướng"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-[272px] max-w-[82vw] flex-col border-r border-[#EFEAE4] bg-white shadow-2xl dark:border-[#26221F] dark:bg-[#161412]"
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Topbar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#EFEAE4] bg-white/95 px-4 backdrop-blur-md transition-colors dark:border-[#26221F] dark:bg-[#161412]/95 lg:px-7">
          {/* Left: Mobile Trigger + Active Page Title */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              aria-expanded={drawerOpen}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] text-[#3F3832] transition-colors hover:bg-[#FDEEE3] hover:text-[#E05A10] dark:border-[#2B2623] dark:bg-[#211E1B] dark:text-[#C7BEB6] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="flex min-w-0 items-center gap-2">
              <PageIcon
                className="h-[18px] w-[18px] shrink-0 text-[#5C534D] dark:text-[#C7BEB6]"
                aria-hidden="true"
              />
              <span className="truncate text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
                {pageHeading.title}
              </span>
            </div>
          </div>

          {/* Right: Contextual Event Search + Theme Toggle + Bell + User Cluster */}
          <div className="flex items-center gap-2.5">
            {showTopSearch && (
              <form onSubmit={handleTopSearchSubmit} className="relative hidden md:block">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8078] dark:text-[#8E847C]"
                />
                <input
                  type="search"
                  value={topSearch}
                  onChange={(e) => handleTopSearchChange(e.target.value)}
                  placeholder="Tìm kiếm sự kiện, khoa, hoạt động..."
                  aria-label="Tìm kiếm nhanh sự kiện, khoa, hoạt động"
                  className="h-9 w-64 rounded-full border border-[#EFEAE4] bg-[#FAF7F4] pl-9 pr-4 text-xs text-[#181512] placeholder:text-[#8A8078] transition-colors focus:border-[#F36F21] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F36F21]/15 dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#FAF6F3] dark:placeholder:text-[#8E847C] dark:focus:border-[#F36F21] dark:focus:bg-[#211E1B] lg:w-80"
                />
              </form>
            )}

            <ThemeToggle />
            <NotificationBell />

            {/* User Quick Menu */}
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                className="flex cursor-pointer items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-[#FAF7F4] dark:hover:bg-[#211E1B]"
              >
                <UserAvatar user={user} sizeClass="h-8 w-8" />
                {isStudent ? (
                  <span className="hidden max-w-[140px] truncate text-xs font-bold text-[#181512] dark:text-[#FAF6F3] sm:inline">
                    {user?.fullName}
                  </span>
                ) : (
                  <div className="hidden max-w-[165px] text-left leading-tight sm:block">
                    <p className="truncate text-xs font-bold text-[#181512] dark:text-[#FAF6F3]">
                      {user?.fullName}
                    </p>
                    <p className="truncate text-[11px] font-medium text-[#7A7068] dark:text-[#9C9289]">
                      {roleSubtitle}
                    </p>
                  </div>
                )}
                <ChevronDown
                  className={cn(
                    'hidden h-3.5 w-3.5 text-[#7A7068] transition-transform dark:text-[#9C9289] sm:block',
                    userMenuOpen && 'rotate-180'
                  )}
                  aria-hidden="true"
                />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-12 z-50 w-56 rounded-2xl border border-[#EFEAE4] bg-white p-1.5 shadow-xl dark:border-[#2B2623] dark:bg-[#1B1917]"
                >
                  <div className="border-b border-[#EFEAE4] px-3 py-2 dark:border-[#2B2623]">
                    <p className="truncate text-xs font-bold text-[#181512] dark:text-[#FAF6F3]">
                      {user?.fullName}
                    </p>
                    <p className="truncate text-[11px] text-[#7A7068] dark:text-[#9C9289]">
                      {user?.email}
                    </p>
                  </div>
                  <Link
                    to={profilePath}
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#3F3832] transition-colors hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C] dark:hover:text-[#FAF6F3]"
                  >
                    <User className="h-4 w-4 text-[#7A7068]" aria-hidden="true" />
                    Hồ sơ cá nhân
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleLogout()}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-6 lg:px-8">
          <Outlet />
        </main>

        {/* Minimal Footer */}
        <footer className="mt-auto border-t border-[#EFEAE4]/80 py-5 text-center text-xs text-[#8A8078] dark:border-[#26221F] dark:text-[#8E847C]">
          © 2026 DNU UniEvent · Trường Đại học Đại Nam
        </footer>
      </div>

      {/* Compact Mobile Bottom Navigation (5 tabs for Student, 2 tabs for TicketScanner) */}
      {mobileBottomNav.length > 0 && (
        <nav
          aria-label="Điều hướng di động"
          className={cn(
            'fixed inset-x-0 bottom-0 z-40 grid border-t border-[#EFEAE4] bg-white/95 backdrop-blur-md dark:border-[#26221F] dark:bg-[#161412]/95 lg:hidden',
            mobileBottomNav.length === 2
              ? 'grid-cols-2'
              : mobileBottomNav.length === 4
                ? 'grid-cols-4'
                : 'grid-cols-5'
          )}
        >
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            const isActive = Boolean(item.match?.(location.pathname));
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors',
                  isActive
                    ? 'font-bold text-[#E05A10] dark:text-[#FF944D]'
                    : 'text-[#7A7068] dark:text-[#9C9289]'
                )}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                <span className="truncate">{item.mobileLabel ?? item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
