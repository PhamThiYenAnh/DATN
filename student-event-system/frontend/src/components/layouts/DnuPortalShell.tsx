import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChartOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  CloseOutlined,
  CrownOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DownOutlined,
  ExportOutlined,
  FileTextOutlined,
  GlobalOutlined,
  IdcardOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
  PlusOutlined,
  QrcodeOutlined,
  SafetyCertificateOutlined,
  SafetyOutlined,
  ScanOutlined,
  TeamOutlined,
  TrophyOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Avatar,
  Breadcrumb,
  Button,
  Drawer,
  Dropdown,
  Grid,
  Input,
  Layout,
  Menu,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { BreadcrumbProps, MenuProps } from 'antd';
import { DnuBrandMark } from '@/components/ui/DnuBrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { appealsApi } from '@/features/appeals/api';
import { authApi } from '@/features/auth/api';
import { eventPermissionsApi } from '@/features/event-permissions/api';
import { eventsApi } from '@/features/events/api';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import { registrationsApi } from '@/features/registrations/api';
import {
  AuthUser,
  getRoleHomePath,
  getRoleProfilePath,
  useAuthStore,
  UserRole,
} from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';

const { Sider, Header, Content, Footer } = Layout;
const { Text } = Typography;

const SIDER_COLLAPSED_STORAGE_KEY = 'dnu-portal-sider-collapsed';

interface NavEntry {
  key: string;
  to: string;
  label: string;
  mobileLabel?: string;
  icon: ReactNode;
  external?: boolean;
  badgeCount?: number;
  match?: (pathname: string) => boolean;
}

interface NavGroup {
  key: string;
  title?: string;
  items: NavEntry[];
}

interface SidebarLiveCounts {
  pendingApprovals: number;
  pendingAppeals: number;
  upcomingTickets: number;
}

function readInitialCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDER_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getInitials(fullName?: string | null): string {
  if (!fullName) return 'DN';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function getRoleSubtitle(user: AuthUser | null, portalRole: UserRole): string {
  if (portalRole === 'Student') {
    return user?.studentCode ? `MSSV: ${user.studentCode}` : 'Sinh viên DNU';
  }
  switch (portalRole) {
    case 'Admin':
      return 'Phòng Công tác Sinh viên';
    case 'EventManager':
      return user?.facultyName || 'Chủ nhiệm Sự kiện';
    case 'TicketScanner':
      return 'Tổ Kiểm soát Vé QR';
    default:
      return 'Sinh viên DNU';
  }
}

function getRolePillText(portalRole: UserRole): string {
  switch (portalRole) {
    case 'Admin':
      return 'PHÒNG CTSV';
    case 'EventManager':
      return 'CHỦ NHIỆM SK';
    case 'TicketScanner':
      return 'SOÁT VÉ QR';
    default:
      return 'SINH VIÊN';
  }
}

function getRoleTagLabel(portalRole: UserRole): string {
  switch (portalRole) {
    case 'Admin':
      return 'Quản trị CTSV';
    case 'EventManager':
      return 'Chủ nhiệm SK';
    case 'TicketScanner':
      return 'Soát vé QR';
    default:
      return 'Sinh viên';
  }
}

function buildNavGroups(portalRole: UserRole, counts: SidebarLiveCounts): NavGroup[] {
  if (portalRole === 'Student') {
    return [
      {
        key: 'student-events',
        title: 'Hoạt động sinh viên',
        items: [
          {
            key: 'explore',
            to: '/events',
            label: 'Khám phá sự kiện',
            mobileLabel: 'Sự kiện',
            icon: <CalendarOutlined />,
            match: (p) =>
              p === '/events' || p.startsWith('/events/') || p.startsWith('/faculties/'),
          },
          {
            key: 'registrations',
            to: '/student/registrations',
            label: 'Vé của tôi',
            mobileLabel: 'Vé',
            icon: <IdcardOutlined />,
            badgeCount: counts.upcomingTickets,
            match: (p) => p.startsWith('/student/registrations'),
          },
          {
            key: 'checkin',
            to: '/student/checkin',
            label: 'Quét QR Hội trường',
            mobileLabel: 'Quét QR',
            icon: <QrcodeOutlined />,
            match: (p) => p.startsWith('/student/checkin'),
          },
        ],
      },
      {
        key: 'student-records',
        title: 'Kết quả & Chứng nhận',
        items: [
          {
            key: 'drl',
            to: '/student/drl',
            label: 'Điểm rèn luyện',
            mobileLabel: 'ĐRL',
            icon: <TrophyOutlined />,
            match: (p) => p.startsWith('/student/drl'),
          },
          {
            key: 'certificates',
            to: '/student/certificates',
            label: 'Chứng nhận',
            mobileLabel: 'Chứng nhận',
            icon: <SafetyCertificateOutlined />,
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
        title: 'Kiểm soát cổng hội trường',
        items: [
          {
            key: 'scanner-desk',
            to: '/scanner',
            label: 'Trạm Soát Vé QR',
            mobileLabel: 'Soát vé',
            icon: <ScanOutlined />,
            match: (p) => p === '/scanner',
          },
          {
            key: 'scanner-events',
            to: '/scanner/events',
            label: 'Lịch trực soát vé',
            mobileLabel: 'Lịch trực',
            icon: <CalendarOutlined />,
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
            icon: <DashboardOutlined />,
            match: (p) => p === '/manager',
          },
          {
            key: 'manager-events',
            to: '/manager/events',
            label: 'Sự kiện phụ trách',
            icon: <CalendarOutlined />,
            match: (p) => p.startsWith('/manager/events'),
          },
          {
            key: 'manager-appeals',
            to: '/manager/appeals',
            label: 'Duyệt đơn xin vắng',
            icon: <FileTextOutlined />,
            badgeCount: counts.pendingAppeals,
            match: (p) => p.startsWith('/manager/appeals'),
          },
        ],
      },
      {
        key: 'manager-tools',
        title: 'Công cụ & Tra cứu',
        items: [
          {
            key: 'manager-scan',
            to: '/manager/scan-ticket',
            label: 'Hỗ trợ Soát vé QR',
            icon: <ScanOutlined />,
            match: (p) => p.startsWith('/manager/scan-ticket'),
          },
          {
            key: 'portal-events',
            to: '/events',
            label: 'Xem cổng Sinh viên',
            icon: <GlobalOutlined />,
            match: (p) => p.startsWith('/events') || p.startsWith('/faculties'),
          },
        ],
      },
    ];
  }

  // Admin (Phòng CTSV)
  return [
    {
      key: 'admin-ops',
      title: 'Điều hành sự kiện',
      items: [
        {
          key: 'admin-dashboard',
          to: '/admin',
          label: 'Tổng quan toàn trường',
          icon: <DashboardOutlined />,
          match: (p) => p === '/admin',
        },
        {
          key: 'admin-events',
          to: '/admin/events',
          label: 'Quản lý sự kiện',
          icon: <CalendarOutlined />,
          match: (p) => p.startsWith('/admin/events'),
        },
        {
          key: 'admin-approvals',
          to: '/admin/approvals',
          label: 'Phê duyệt đề xuất',
          icon: <CheckSquareOutlined />,
          badgeCount: counts.pendingApprovals,
          match: (p) => p.startsWith('/admin/approvals'),
        },
        {
          key: 'admin-appeals',
          to: '/admin/appeals',
          label: 'Duyệt đơn xin vắng',
          icon: <FileTextOutlined />,
          badgeCount: counts.pendingAppeals,
          match: (p) => p.startsWith('/admin/appeals'),
        },
      ],
    },
    {
      key: 'admin-system',
      title: 'Quản trị hệ thống',
      items: [
        {
          key: 'admin-master-data',
          to: '/admin/master-data',
          label: 'Danh mục & Học kỳ',
          icon: <DatabaseOutlined />,
          match: (p) => p.startsWith('/admin/master-data'),
        },
        {
          key: 'admin-users',
          to: '/admin/users',
          label: 'Tài khoản & Phân quyền',
          icon: <TeamOutlined />,
          match: (p) => p.startsWith('/admin/users'),
        },
      ],
    },
    {
      key: 'admin-tools',
      title: 'Công cụ & Tra cứu',
      items: [
        {
          key: 'admin-scan',
          to: '/admin/scan-ticket',
          label: 'Giám sát Trạm Soát vé',
          icon: <ScanOutlined />,
          match: (p) => p.startsWith('/admin/scan-ticket'),
        },
        {
          key: 'portal-events',
          to: '/events',
          label: 'Xem cổng Sinh viên',
          icon: <GlobalOutlined />,
          match: (p) => p.startsWith('/events') || p.startsWith('/faculties'),
        },
        {
          key: 'hangfire',
          to: '/hangfire',
          label: 'Tác vụ chạy nền',
          icon: <BarChartOutlined />,
          external: true,
        },
      ],
    },
  ];
}

interface CrumbMeta {
  label: string;
  to?: string;
}

function resolveBreadcrumbs(pathname: string, portalRole: UserRole): CrumbMeta[] {
  const rootByRole: Record<UserRole, CrumbMeta> = {
    Admin: { label: 'Quản trị CTSV', to: '/admin' },
    EventManager: { label: 'Chủ nhiệm Sự kiện', to: '/manager' },
    TicketScanner: { label: 'Trạm Soát Vé', to: '/scanner' },
    Student: { label: 'Cổng Sinh viên', to: '/events' },
  };
  const root = rootByRole[portalRole];

  if (pathname === '/admin') {
    return [{ label: 'Quản trị CTSV' }, { label: 'Tổng quan toàn trường' }];
  }
  if (pathname === '/admin/events') {
    return [root, { label: 'Quản lý sự kiện' }];
  }
  if (pathname.startsWith('/admin/events/') && pathname.endsWith('/registrations')) {
    return [
      root,
      { label: 'Quản lý sự kiện', to: '/admin/events' },
      { label: 'Điều hành & Phân quyền' },
    ];
  }
  if (pathname.startsWith('/admin/events/') && pathname.endsWith('/live-qr')) {
    return [
      root,
      { label: 'Quản lý sự kiện', to: '/admin/events' },
      { label: 'Chiếu QR Hội trường' },
    ];
  }
  if (pathname.startsWith('/admin/approvals')) {
    return [root, { label: 'Phê duyệt đề xuất' }];
  }
  if (pathname.startsWith('/admin/appeals')) {
    return [root, { label: 'Duyệt đơn xin vắng' }];
  }
  if (pathname.startsWith('/admin/scan-ticket')) {
    return [root, { label: 'Giám sát Trạm Soát vé' }];
  }
  if (pathname.startsWith('/admin/master-data')) {
    return [root, { label: 'Danh mục & Học kỳ' }];
  }
  if (pathname.startsWith('/admin/users')) {
    return [root, { label: 'Tài khoản & Phân quyền' }];
  }

  if (pathname === '/manager') {
    return [{ label: 'Chủ nhiệm Sự kiện' }, { label: 'Tổng quan Chủ nhiệm' }];
  }
  if (pathname === '/manager/events') {
    return [root, { label: 'Sự kiện phụ trách' }];
  }
  if (pathname.startsWith('/manager/events/') && pathname.endsWith('/registrations')) {
    return [
      root,
      { label: 'Sự kiện phụ trách', to: '/manager/events' },
      { label: 'Điều hành & Phân quyền' },
    ];
  }
  if (pathname.startsWith('/manager/events/') && pathname.endsWith('/live-qr')) {
    return [
      root,
      { label: 'Sự kiện phụ trách', to: '/manager/events' },
      { label: 'Chiếu QR Hội trường' },
    ];
  }
  if (pathname.startsWith('/manager/scan-ticket')) {
    return [root, { label: 'Hỗ trợ Soát vé QR' }];
  }
  if (pathname.startsWith('/manager/appeals')) {
    return [root, { label: 'Duyệt đơn xin vắng' }];
  }

  if (pathname === '/scanner') {
    return [{ label: 'Trạm Soát Vé' }, { label: 'Quét vé QR' }];
  }
  if (pathname.startsWith('/scanner/events')) {
    return [root, { label: 'Lịch trực soát vé' }];
  }

  if (pathname.startsWith('/student/registrations')) {
    return [root, { label: 'Vé của tôi' }];
  }
  if (pathname.startsWith('/student/checkin')) {
    return [root, { label: 'Quét QR Hội trường' }];
  }
  if (pathname.startsWith('/student/drl')) {
    return [root, { label: 'Điểm rèn luyện' }];
  }
  if (pathname.startsWith('/student/certificates')) {
    return [root, { label: 'Chứng nhận' }];
  }

  if (pathname === '/scoped-events') {
    return [root, { label: 'Sự kiện được phân quyền' }];
  }
  if (pathname.startsWith('/scoped-events/scan-ticket')) {
    return [
      root,
      { label: 'Sự kiện được phân quyền', to: '/scoped-events' },
      { label: 'Trạm Soát Vé QR' },
    ];
  }
  if (pathname.startsWith('/scoped-events/') && pathname.endsWith('/live-qr')) {
    return [
      root,
      { label: 'Sự kiện được phân quyền', to: '/scoped-events' },
      { label: 'Chiếu QR Hội trường' },
    ];
  }
  if (pathname.startsWith('/scoped-events/') && pathname.endsWith('/manage')) {
    return [
      root,
      { label: 'Sự kiện được phân quyền', to: '/scoped-events' },
      { label: 'Điều hành sự kiện' },
    ];
  }

  if (pathname === '/events') {
    return portalRole === 'Student'
      ? [{ label: 'Cổng Sinh viên' }, { label: 'Khám phá sự kiện' }]
      : [root, { label: 'Cổng sự kiện Sinh viên' }];
  }
  if (pathname.startsWith('/events/')) {
    return [root, { label: 'Sự kiện', to: '/events' }, { label: 'Chi tiết sự kiện' }];
  }
  if (pathname.startsWith('/faculties/')) {
    return [root, { label: 'Sự kiện', to: '/events' }, { label: 'Hồ sơ Khoa / Đơn vị' }];
  }

  if (pathname.endsWith('/profile')) {
    return [root, { label: 'Hồ sơ cá nhân' }];
  }

  return [root, { label: 'DNU UniEvent' }];
}

export function DnuPortalShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.theme);
  const isDark = mode === 'dark';
  const screens = Grid.useBreakpoint();

  const user = useAuthStore((s) => s.user);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const logout = useAuthStore((s) => s.logout);

  const portalRole: UserRole = user?.role ?? 'Student';
  const isStudent = portalRole === 'Student';
  const isScanner = portalRole === 'TicketScanner';
  const homePath = getRoleHomePath(portalRole);
  const profilePath = getRoleProfilePath(portalRole);
  const roleSubtitle = getRoleSubtitle(user, portalRole);
  const rolePillText = getRolePillText(portalRole);

  const sidebarBg = isDark ? '#0B0E14' : '#111827';
  const sidebarBorder = '#1F2937';

  const isDesktop =
    screens.lg !== undefined
      ? screens.lg
      : typeof window !== 'undefined'
        ? window.innerWidth >= 992
        : true;

  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hasScopedNav, setHasScopedNav] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [liveCounts, setLiveCounts] = useState<SidebarLiveCounts>({
    pendingApprovals: 0,
    pendingAppeals: 0,
    upcomingTickets: 0,
  });

  const urlQuery = searchParams.get('q') ?? '';
  const [topSearch, setTopSearch] = useState(urlQuery);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    setTopSearch(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.search]);

  // Scoped per-event menu discovery for Student & TicketScanner
  useEffect(() => {
    if (!user?.id || (portalRole !== 'Student' && portalRole !== 'TicketScanner')) {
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

  // Live sidebar work-queue count badges (non-blocking, safe catch, refreshes on navigation)
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    async function loadLiveCounts() {
      try {
        if (portalRole === 'Admin') {
          const [pendingEvs, pendingApps] = await Promise.all([
            eventsApi.list({ status: 'Pending', page: 1, pageSize: 1 }).catch(() => null),
            appealsApi.list({ status: 'Pending' }).catch(() => []),
          ]);
          if (cancelled) return;
          setLiveCounts({
            pendingApprovals: pendingEvs?.totalCount ?? 0,
            pendingAppeals: pendingApps.length,
            upcomingTickets: 0,
          });
        } else if (portalRole === 'EventManager') {
          const pendingApps = await appealsApi.list({ status: 'Pending' }).catch(() => []);
          if (cancelled) return;
          setLiveCounts({
            pendingApprovals: 0,
            pendingAppeals: pendingApps.length,
            upcomingTickets: 0,
          });
        } else if (portalRole === 'Student') {
          const regs = await registrationsApi.getMyRegistrations().catch(() => []);
          if (cancelled) return;
          const upcoming = regs.filter((r) => r.status === 'Confirmed').length;
          setLiveCounts({
            pendingApprovals: 0,
            pendingAppeals: 0,
            upcomingTickets: upcoming,
          });
        }
      } catch {
        // Ignore transient badge fetch errors
      }
    }

    void loadLiveCounts();
    return () => {
      cancelled = true;
    };
  }, [user?.id, portalRole, location.pathname]);

  const handleToggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDER_COLLAPSED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage write failures
      }
      return next;
    });
  }, []);

  const navGroups = useMemo(() => {
    const base = buildNavGroups(portalRole, liveCounts);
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
            icon: <SafetyOutlined />,
            match: (p: string) => p.startsWith('/scoped-events'),
          },
        ],
      },
    ];
  }, [portalRole, hasScopedNav, liveCounts]);

  const flatNavItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);

  const navItemByKey = useMemo(() => {
    const map = new Map<string, NavEntry>();
    for (const item of flatNavItems) {
      map.set(item.key, item);
    }
    return map;
  }, [flatNavItems]);

  const selectedKey = useMemo(() => {
    const matched = flatNavItems.find((item) => !item.external && item.match?.(location.pathname));
    return matched ? [matched.key] : [];
  }, [flatNavItems, location.pathname]);

  const buildMenuItems = useCallback(
    (isCollapsedView: boolean): MenuProps['items'] => {
      const toMenuItem = (item: NavEntry) => {
        if (item.external) {
          return {
            key: item.key,
            icon: item.icon,
            title: item.label,
            label: (
              <a
                href={item.to}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 text-inherit no-underline"
              >
                <span className="truncate">{item.label}</span>
                <ExportOutlined style={{ fontSize: 11, opacity: 0.65 }} aria-hidden="true" />
              </a>
            ),
          };
        }

        const hasCount = typeof item.badgeCount === 'number' && item.badgeCount > 0;
        return {
          key: item.key,
          icon: item.icon,
          title: item.label,
          label:
            !isCollapsedView && hasCount ? (
              <span className="flex items-center justify-between gap-2">
                <span className="truncate">{item.label}</span>
                <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#F36F21] px-1.5 text-[11px] font-bold leading-none text-white tabular-nums">
                  {item.badgeCount! > 99 ? '99+' : item.badgeCount}
                </span>
              </span>
            ) : (
              item.label
            ),
        };
      };

      return navGroups
        .map((group) => {
          if (group.title) {
            return {
              type: 'group' as const,
              key: group.key,
              label: group.title,
              children: group.items.map(toMenuItem),
            };
          }
          return group.items.map(toMenuItem);
        })
        .flat();
    },
    [navGroups]
  );

  const desktopMenuItems = useMemo(() => buildMenuItems(collapsed), [buildMenuItems, collapsed]);
  const mobileMenuItems = useMemo(() => buildMenuItems(false), [buildMenuItems]);

  const handleMenuClick = useCallback<NonNullable<MenuProps['onClick']>>(
    ({ key }) => {
      const target = navItemByKey.get(key);
      if (!target || target.external) return;
      navigate(target.to);
      setDrawerOpen(false);
    },
    [navItemByKey, navigate]
  );

  const breadcrumbs = useMemo(
    () => resolveBreadcrumbs(location.pathname, portalRole),
    [location.pathname, portalRole]
  );

  const breadcrumbItems: BreadcrumbProps['items'] = useMemo(
    () =>
      breadcrumbs.map((crumb, idx) => {
        const isLast = idx === breadcrumbs.length - 1;
        return {
          title:
            crumb.to && !isLast ? (
              <Link to={crumb.to}>{crumb.label}</Link>
            ) : (
              <span style={{ fontWeight: isLast ? 600 : 400 }}>{crumb.label}</span>
            ),
        };
      }),
    [breadcrumbs]
  );

  const activeMobileTitle = breadcrumbs[breadcrumbs.length - 1]?.label ?? 'DNU UniEvent';

  const showTopSearch =
    location.pathname === '/events' ||
    location.pathname.startsWith('/events/') ||
    location.pathname.startsWith('/faculties/');

  const handleTopSearchChange = useCallback(
    (nextValue: string) => {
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
    },
    [location.pathname, navigate, searchParams]
  );

  const handleTopSearchSubmit = useCallback(
    (value: string) => {
      const trimmed = value.trim();
      const nextParams = new URLSearchParams();
      if (trimmed) {
        nextParams.set('q', trimmed);
      }
      navigate({ pathname: '/events', search: nextParams.toString() });
    },
    [navigate]
  );

  const handleLogout = useCallback(async () => {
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
  }, [logout, refreshToken]);

  const userDropdownItems: MenuProps['items'] = useMemo(
    () => [
      {
        key: 'user-summary',
        disabled: true,
        style: { cursor: 'default', paddingBlock: 8, opacity: 1 },
        label: (
          <div style={{ minWidth: 200, maxWidth: 240 }}>
            <Text strong style={{ display: 'block', fontSize: 13, color: token.colorText }}>
              {user?.fullName || 'Người dùng DNU'}
            </Text>
            <Text
              type="secondary"
              ellipsis
              style={{ display: 'block', fontSize: 12, marginTop: 1 }}
            >
              {user?.email}
            </Text>
            <Space size={6} wrap style={{ marginTop: 8 }}>
              <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                {getRoleTagLabel(portalRole)}
              </Tag>
              {isStudent ? (
                <Tag
                  color="gold"
                  bordered={false}
                  icon={<CrownOutlined aria-hidden="true" />}
                  style={{ marginInlineEnd: 0, fontSize: 11 }}
                >
                  <span className="tabular-nums">{user?.reputationScore ?? 100}/100 Uy tín</span>
                </Tag>
              ) : null}
            </Space>
          </div>
        ),
      },
      { type: 'divider' },
      {
        key: 'profile',
        icon: <UserOutlined aria-hidden="true" />,
        label: 'Hồ sơ cá nhân',
        onClick: () => navigate(profilePath),
      },
      { type: 'divider' },
      {
        key: 'logout',
        icon: <LogoutOutlined aria-hidden="true" />,
        label: 'Đăng xuất',
        danger: true,
        onClick: () => void handleLogout(),
      },
    ],
    [
      handleLogout,
      isStudent,
      navigate,
      portalRole,
      profilePath,
      token.colorText,
      user?.email,
      user?.fullName,
      user?.reputationScore,
    ]
  );

  const mobileBottomNav = isStudent || isScanner ? flatNavItems : [];

  const headerAvatarElement = (
    <Avatar
      size={30}
      src={user?.avatarUrl && !avatarFailed ? user.avatarUrl : undefined}
      onError={() => {
        setAvatarFailed(true);
        return true;
      }}
      style={{
        backgroundColor: token.colorPrimaryBg,
        color: token.colorPrimary,
        fontWeight: 700,
        fontSize: 12,
        border: `1px solid ${token.colorBorderSecondary}`,
        flexShrink: 0,
      }}
    >
      {getInitials(user?.fullName)}
    </Avatar>
  );

  const sidebarAvatarElement = (
    <Avatar
      size={34}
      src={user?.avatarUrl && !avatarFailed ? user.avatarUrl : undefined}
      onError={() => {
        setAvatarFailed(true);
        return true;
      }}
      style={{
        backgroundColor: 'rgba(243, 111, 33, 0.22)',
        color: '#FF944D',
        fontWeight: 700,
        fontSize: 12.5,
        border: '1px solid rgba(243, 111, 33, 0.35)',
        flexShrink: 0,
      }}
    >
      {getInitials(user?.fullName)}
    </Avatar>
  );

  // Zone 2: Role-specific Quick Action inside Dark-Slate Sidebar (semantic Link for navigation)
  const renderSidebarQuickAction = (isCollapsedView: boolean) => {
    if (portalRole === 'Admin' || portalRole === 'EventManager') {
      const label =
        portalRole === 'Admin' ? 'Tạo & Phân công sự kiện' : 'Đề xuất sự kiện mới';
      const target =
        portalRole === 'Admin' ? '/admin/events?create=1' : '/manager/events?create=1';

      if (isCollapsedView) {
        return (
          <div className="flex justify-center px-2 pt-3 pb-1">
            <Tooltip title={label} placement="right">
              <Link
                to={target}
                aria-label={label}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#F36F21] text-white no-underline transition-colors hover:bg-[#E05A10] hover:text-white"
              >
                <PlusOutlined style={{ fontSize: 17 }} aria-hidden="true" />
              </Link>
            </Tooltip>
          </div>
        );
      }

      return (
        <div className="px-3 pt-3 pb-1">
          <Link
            to={target}
            onClick={() => setDrawerOpen(false)}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#F36F21] px-3 text-[13px] font-semibold text-white no-underline transition-colors hover:bg-[#E05A10] hover:text-white"
          >
            <PlusOutlined style={{ fontSize: 14 }} aria-hidden="true" />
            <span className="truncate">{label}</span>
          </Link>
        </div>
      );
    }

    if (portalRole === 'Student') {
      const label = 'Quét QR Hội trường';
      if (isCollapsedView) {
        return (
          <div className="flex justify-center px-2 pt-3 pb-1">
            <Tooltip title={label} placement="right">
              <Link
                to="/student/checkin"
                aria-label={label}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#F36F21]/55 bg-[#F36F21]/15 text-[#FF944D] no-underline transition-colors hover:border-[#F36F21] hover:bg-[#F36F21]/25 hover:text-white"
              >
                <QrcodeOutlined style={{ fontSize: 18 }} aria-hidden="true" />
              </Link>
            </Tooltip>
          </div>
        );
      }

      return (
        <div className="px-3 pt-3 pb-1">
          <Link
            to="/student/checkin"
            onClick={() => setDrawerOpen(false)}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#F36F21]/60 bg-[#F36F21]/15 px-3 text-[13px] font-semibold text-[#FFA168] no-underline transition-colors hover:border-[#F36F21] hover:bg-[#F36F21]/25 hover:text-white"
          >
            <QrcodeOutlined style={{ fontSize: 16 }} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        </div>
      );
    }

    // TicketScanner live desk quick link
    const label = 'Bàn Soát Vé Trực Tuyến';
    if (isCollapsedView) {
      return (
        <div className="flex justify-center px-2 pt-3 pb-1">
          <Tooltip title={label} placement="right">
            <Link
              to="/scanner"
              aria-label={label}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 no-underline transition-colors hover:bg-emerald-500/25 hover:text-emerald-300"
            >
              <ScanOutlined style={{ fontSize: 18 }} aria-hidden="true" />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-400" />
            </Link>
          </Tooltip>
        </div>
      );
    }

    return (
      <div className="px-3 pt-3 pb-1">
        <Link
          to="/scanner"
          onClick={() => setDrawerOpen(false)}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3 text-[13px] font-semibold text-emerald-300 no-underline transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/20 hover:text-emerald-200"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />
          <span className="truncate">{label}</span>
        </Link>
      </div>
    );
  };

  // Complete 4-Zone Dark-Slate Sidebar Content (reused for Desktop Sider & Mobile Drawer)
  const renderSidebarContent = (isCollapsedView: boolean, isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col" style={{ background: sidebarBg }}>
      {/* ZONE 1: Brand & Role Identity Header (72px) */}
      <div
        style={{
          height: 72,
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCollapsedView ? 'center' : 'space-between',
          paddingInline: isCollapsedView ? 0 : 16,
          borderBottom: `1px solid ${sidebarBorder}`,
          flexShrink: 0,
        }}
      >
        <Tooltip title={isCollapsedView ? `DNU UniEvent · ${rolePillText}` : undefined} placement="right">
          <Link
            to={homePath}
            onClick={() => {
              if (isMobileDrawer) setDrawerOpen(false);
            }}
            className="flex min-w-0 items-center gap-3 no-underline"
            aria-label="DNU UniEvent — Trang chủ"
          >
            <DnuBrandMark size="sm" variant="orange" />
            {!isCollapsedView ? (
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[15.5px] font-extrabold tracking-tight text-white">
                    DNU UniEvent
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="truncate text-[11px] text-[#9CA3AF]">
                    Trường Đại học Đại Nam
                  </span>
                </div>
                <span className="mt-1 inline-block rounded bg-[#F36F21]/18 px-1.5 py-[1px] text-[9.5px] font-bold tracking-wider text-[#FF944D]">
                  {rolePillText}
                </span>
              </div>
            ) : null}
          </Link>
        </Tooltip>

        {isMobileDrawer ? (
          <Button
            type="text"
            size="small"
            icon={<CloseOutlined style={{ color: '#9CA3AF' }} aria-hidden="true" />}
            aria-label="Đóng thanh điều hướng"
            onClick={() => setDrawerOpen(false)}
          />
        ) : null}
      </div>

      {/* ZONE 2: Role Quick Action */}
      {renderSidebarQuickAction(isCollapsedView)}

      {/* ZONE 3: Grouped Navigation Menu + Live Count Badges */}
      <div className="dnu-sidebar-scroll flex-1 overflow-y-auto overflow-x-hidden py-1.5">
        <Menu
          theme="dark"
          mode="inline"
          inlineCollapsed={isCollapsedView}
          selectedKeys={selectedKey}
          items={isMobileDrawer ? mobileMenuItems : desktopMenuItems}
          onClick={handleMenuClick}
          className="dnu-dark-sidebar-menu"
          style={{ borderInlineEnd: 0, background: 'transparent' }}
        />
      </div>

      {/* ZONE 4: Sticky Bottom Account & One-Click Logout Card */}
      <div
        style={{
          borderTop: `1px solid ${sidebarBorder}`,
          padding: isCollapsedView ? '10px 8px' : '12px',
          flexShrink: 0,
        }}
      >
        {isCollapsedView ? (
          <div className="flex flex-col items-center gap-2">
            <Tooltip title={`${user?.fullName || 'Người dùng DNU'} — Hồ sơ cá nhân`} placement="right">
              <button
                type="button"
                aria-label="Mở hồ sơ cá nhân"
                onClick={() => navigate(profilePath)}
                className="cursor-pointer rounded-full border-0 bg-transparent p-0"
              >
                {sidebarAvatarElement}
              </button>
            </Tooltip>
            <Tooltip title="Đăng xuất" placement="right">
              <button
                type="button"
                aria-label="Đăng xuất"
                onClick={() => void handleLogout()}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#1F2937] bg-white/[0.04] text-[#9CA3AF] transition-colors hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-400"
              >
                <LogoutOutlined style={{ fontSize: 14 }} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        ) : (
          <div
            className="rounded-lg p-2.5"
            style={{
              background: 'rgba(255, 255, 255, 0.04)',
              border: `1px solid ${sidebarBorder}`,
            }}
          >
            <div className="flex items-center gap-2.5">
              {sidebarAvatarElement}
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[13px] font-semibold text-gray-100">
                  {user?.fullName || 'Người dùng DNU'}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-[#9CA3AF]">{roleSubtitle}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Tooltip title="Hồ sơ cá nhân">
                  <button
                    type="button"
                    aria-label="Hồ sơ cá nhân"
                    onClick={() => {
                      navigate(profilePath);
                      setDrawerOpen(false);
                    }}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#9CA3AF] transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <UserOutlined style={{ fontSize: 14 }} aria-hidden="true" />
                  </button>
                </Tooltip>
                <Tooltip title="Đăng xuất">
                  <button
                    type="button"
                    aria-label="Đăng xuất"
                    onClick={() => void handleLogout()}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#9CA3AF] transition-colors hover:bg-red-500/15 hover:text-red-400"
                  >
                    <LogoutOutlined style={{ fontSize: 14 }} aria-hidden="true" />
                  </button>
                </Tooltip>
              </div>
            </div>

            {isStudent ? (
              <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px]">
                <span className="text-[#9CA3AF]">Điểm Uy tín SV</span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 font-bold tabular-nums text-amber-300">
                  <CrownOutlined aria-hidden="true" style={{ fontSize: 11 }} />
                  {user?.reputationScore ?? 100}/100
                </span>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <Layout style={{ minHeight: '100dvh', background: token.colorBgLayout }}>
      {/* Desktop Dark-Slate Architectural Collapsible Sider */}
      {isDesktop ? (
        <Sider
          width={264}
          collapsedWidth={76}
          collapsible
          collapsed={collapsed}
          trigger={null}
          style={{
            position: 'sticky',
            top: 0,
            height: '100dvh',
            background: sidebarBg,
            borderRight: `1px solid ${sidebarBorder}`,
            zIndex: 25,
          }}
        >
          {renderSidebarContent(collapsed, false)}
        </Sider>
      ) : null}

      {/* Mobile Dark-Slate Navigation Drawer */}
      <Drawer
        placement="left"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={284}
        styles={{
          body: { padding: 0, height: '100%', background: sidebarBg },
          header: { display: 'none' },
        }}
      >
        {renderSidebarContent(false, true)}
      </Drawer>

      {/* Main Column */}
      <Layout style={{ minWidth: 0, background: token.colorBgLayout }}>
        {/* Flat Sticky Enterprise Header (56px) */}
        <Header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 30,
            height: 56,
            lineHeight: 'normal',
            paddingInline: isDesktop ? 24 : 12,
            background: token.colorBgContainer,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          {/* Left: Ant Design Pro Sidebar Fold/Unfold or Mobile Trigger + Breadcrumb */}
          <div className="flex min-w-0 items-center gap-3">
            {isDesktop ? (
              <Tooltip
                title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              >
                <Button
                  type="text"
                  icon={
                    collapsed ? (
                      <MenuUnfoldOutlined style={{ fontSize: 17 }} aria-hidden="true" />
                    ) : (
                      <MenuFoldOutlined style={{ fontSize: 17 }} aria-hidden="true" />
                    )
                  }
                  aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                  onClick={handleToggleCollapsed}
                  style={{
                    width: 36,
                    height: 36,
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: token.colorTextSecondary,
                  }}
                />
              </Tooltip>
            ) : (
              <Button
                type="text"
                icon={<MenuOutlined style={{ fontSize: 17 }} aria-hidden="true" />}
                aria-label="Mở menu điều hướng"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
                style={{
                  width: 36,
                  height: 36,
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              />
            )}

            <div className="hidden min-w-0 sm:block">
              <Breadcrumb items={breadcrumbItems} />
            </div>
            <Text
              strong
              ellipsis
              className="sm:hidden"
              style={{ fontSize: 14, maxWidth: 185 }}
            >
              {activeMobileTitle}
            </Text>
          </div>

          {/* Right: Contextual Search + Theme Toggle + NotificationBell + User Dropdown */}
          <Space size={8} align="center" style={{ flexShrink: 0 }}>
            {showTopSearch ? (
              <div className="hidden md:block">
                <Input.Search
                  allowClear
                  size="middle"
                  value={topSearch}
                  onChange={(e) => handleTopSearchChange(e.target.value)}
                  onSearch={handleTopSearchSubmit}
                  placeholder="Tìm kiếm sự kiện, khoa..."
                  aria-label="Tìm kiếm sự kiện, khoa"
                  style={{ width: 256 }}
                />
              </div>
            ) : null}

            <ThemeToggle />
            <NotificationBell />

            <Dropdown
              menu={{ items: userDropdownItems }}
              trigger={['click']}
              placement="bottomRight"
            >
              <button
                type="button"
                aria-label="Tài khoản người dùng"
                className="flex cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent px-2 py-1 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                style={{ color: token.colorText }}
              >
                {headerAvatarElement}
                <div className="hidden max-w-[172px] text-left leading-tight sm:block">
                  <div
                    className="truncate text-[13px] font-semibold"
                    style={{ color: token.colorText }}
                  >
                    {user?.fullName || 'Người dùng DNU'}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    {isStudent ? (
                      <Tag
                        color="gold"
                        bordered={false}
                        icon={<CrownOutlined aria-hidden="true" />}
                        style={{
                          marginInlineEnd: 0,
                          fontSize: 10,
                          lineHeight: '16px',
                          paddingInline: 5,
                        }}
                      >
                        <span className="tabular-nums">{user?.reputationScore ?? 100}/100</span>
                      </Tag>
                    ) : (
                      <Tag
                        color="orange"
                        bordered={false}
                        style={{
                          marginInlineEnd: 0,
                          fontSize: 10,
                          lineHeight: '16px',
                          paddingInline: 5,
                        }}
                      >
                        {getRoleTagLabel(portalRole)}
                      </Tag>
                    )}
                  </div>
                </div>
                <DownOutlined
                  className="hidden sm:inline-block"
                  style={{ fontSize: 10, color: token.colorTextTertiary }}
                  aria-hidden="true"
                />
              </button>
            </Dropdown>
          </Space>
        </Header>

        {/* Spacious Main Scrollable Content (1520px Enterprise Canvas) */}
        <Content className="mx-auto w-full max-w-[1520px] flex-1 px-4 py-5 lg:px-8 lg:py-6">
          <Outlet />
        </Content>

        {/* Enterprise Minimal Footer */}
        <Footer
          style={{
            textAlign: 'center',
            padding:
              mobileBottomNav.length > 0 && !isDesktop
                ? '16px 24px calc(72px + env(safe-area-inset-bottom))'
                : '16px 24px',
            background: 'transparent',
            borderTop: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Text type="secondary" style={{ fontSize: 12 }}>
            © 2026 DNU UniEvent · Trường Đại học Đại Nam
          </Text>
        </Footer>
      </Layout>

      {/* Mobile Bottom Navigation for Student & TicketScanner */}
      {mobileBottomNav.length > 0 && !isDesktop ? (
        <nav
          aria-label="Điều hướng di động"
          className="fixed inset-x-0 bottom-0 z-40 flex items-stretch"
          style={{
            background: token.colorBgContainer,
            borderTop: `1px solid ${token.colorBorderSecondary}`,
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          {mobileBottomNav.map((item) => {
            const isActive = Boolean(item.match?.(location.pathname));
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className="flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] no-underline transition-colors"
                style={{
                  color: isActive ? token.colorPrimary : token.colorTextSecondary,
                  fontWeight: isActive ? 600 : 500,
                }}
              >
                <span style={{ fontSize: 18, lineHeight: 1 }}>{item.icon}</span>
                <span className="max-w-full truncate">{item.mobileLabel ?? item.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </Layout>
  );
}
