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
  match?: (pathname: string) => boolean;
}

interface NavGroup {
  key: string;
  title?: string;
  items: NavEntry[];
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

function buildNavGroups(portalRole: UserRole): NavGroup[] {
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

  // Admin (Phòng CTSV) — 3 distinct administrative groups
  return [
    {
      key: 'admin-ops',
      title: 'Điều hành Sự kiện',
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
          label: 'Quản lý & Phân công SK',
          icon: <CalendarOutlined />,
          match: (p) => p.startsWith('/admin/events'),
        },
        {
          key: 'admin-approvals',
          to: '/admin/approvals',
          label: 'Phê duyệt đề xuất',
          icon: <CheckSquareOutlined />,
          match: (p) => p.startsWith('/admin/approvals'),
        },
        {
          key: 'admin-appeals',
          to: '/admin/appeals',
          label: 'Duyệt đơn xin vắng',
          icon: <FileTextOutlined />,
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
      title: 'Công cụ & Giám sát',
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

  // Admin routes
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

  // EventManager routes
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

  // TicketScanner routes
  if (pathname === '/scanner') {
    return [{ label: 'Trạm Soát Vé' }, { label: 'Quét vé QR' }];
  }
  if (pathname.startsWith('/scanner/events')) {
    return [root, { label: 'Lịch trực soát vé' }];
  }

  // Student routes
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

  // Scoped events workspace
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

  // Shared Event & Faculty Portal
  if (pathname === '/events') {
    return portalRole === 'Student'
      ? [{ label: 'Cổng Sinh viên' }, { label: 'Khám phá sự kiện' }]
      : [root, { label: 'Cổng sự kiện Sinh viên' }];
  }
  if (pathname.startsWith('/events/')) {
    return [
      root,
      { label: 'Sự kiện', to: '/events' },
      { label: 'Chi tiết sự kiện' },
    ];
  }
  if (pathname.startsWith('/faculties/')) {
    return [
      root,
      { label: 'Sự kiện', to: '/events' },
      { label: 'Hồ sơ Khoa / Đơn vị' },
    ];
  }

  // Profile routes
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
  const screens = Grid.useBreakpoint();

  const user = useAuthStore((s) => s.user);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const logout = useAuthStore((s) => s.logout);

  const portalRole: UserRole = user?.role ?? 'Student';
  const isStudent = portalRole === 'Student';
  const isScanner = portalRole === 'TicketScanner';
  const brandAccent = getBrandAccent(portalRole);
  const homePath = getRoleHomePath(portalRole);
  const profilePath = getRoleProfilePath(portalRole);
  const roleSubtitle = getRoleSubtitle(user, portalRole);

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
    const base = buildNavGroups(portalRole);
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
  }, [portalRole, hasScopedNav]);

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

  const menuItems: MenuProps['items'] = useMemo(() => {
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
              className="flex items-center justify-between gap-2"
            >
              <span className="truncate">{item.label}</span>
              <ExportOutlined style={{ fontSize: 11, opacity: 0.65 }} />
            </a>
          ),
        };
      }
      return {
        key: item.key,
        icon: item.icon,
        label: item.label,
      };
    };

    return navGroups.map((group) => {
      if (group.title) {
        return {
          type: 'group' as const,
          key: group.key,
          label: group.title,
          children: group.items.map(toMenuItem),
        };
      }
      return group.items.map(toMenuItem);
    }).flat();
  }, [navGroups]);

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

  // Only show compact Input.Search on Event/Faculty Portal routes (/events or /faculties)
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
                  icon={<CrownOutlined />}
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
        icon: <UserOutlined />,
        label: 'Hồ sơ cá nhân',
        onClick: () => navigate(profilePath),
      },
      { type: 'divider' },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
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

  const avatarElement = (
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

  return (
    <Layout style={{ minHeight: '100dvh', background: token.colorBgLayout }}>
      {/* Desktop Enterprise Collapsible Sider */}
      {isDesktop ? (
        <Sider
          width={248}
          collapsedWidth={68}
          collapsible
          collapsed={collapsed}
          trigger={null}
          style={{
            position: 'sticky',
            top: 0,
            height: '100dvh',
            background: token.colorBgContainer,
            borderRight: `1px solid ${token.colorBorderSecondary}`,
            zIndex: 25,
          }}
        >
          <div className="flex h-full flex-col">
            {/* Brand Header */}
            <div
              style={{
                height: 56,
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'flex-start',
                paddingInline: collapsed ? 0 : 16,
                borderBottom: `1px solid ${token.colorBorderSecondary}`,
                flexShrink: 0,
              }}
            >
              <Link
                to={homePath}
                className="flex min-w-0 items-center gap-2.5 no-underline"
                aria-label={`DNU ${brandAccent} — Trang chủ`}
              >
                <DnuBrandMark size="sm" variant="orange" />
                {!collapsed ? (
                  <div className="min-w-0 leading-tight">
                    <div
                      className="truncate text-[14px] font-bold tracking-tight"
                      style={{ color: token.colorText }}
                    >
                      DNU <span style={{ color: token.colorPrimary }}>{brandAccent}</span>
                    </div>
                    <div
                      className="truncate text-[11px]"
                      style={{ color: token.colorTextTertiary }}
                    >
                      Đại học Đại Nam
                    </div>
                  </div>
                ) : null}
              </Link>
            </div>

            {/* Ant Design Vertical Grouped Menu */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden py-2">
              <Menu
                mode="inline"
                selectedKeys={selectedKey}
                items={menuItems}
                onClick={handleMenuClick}
                className="dnu-portal-menu"
                style={{ borderInlineEnd: 0, background: 'transparent' }}
              />
            </div>

            {/* Collapse / Expand Footer Trigger */}
            <div
              style={{
                borderTop: `1px solid ${token.colorBorderSecondary}`,
                padding: collapsed ? '8px' : '8px 12px',
                flexShrink: 0,
              }}
            >
              <Tooltip title={collapsed ? 'Mở rộng thanh điều hướng' : undefined} placement="right">
                <Button
                  type="text"
                  block
                  onClick={handleToggleCollapsed}
                  aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                  icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                  style={{
                    justifyContent: collapsed ? 'center' : 'flex-start',
                    color: token.colorTextSecondary,
                    height: 36,
                    fontWeight: 500,
                  }}
                >
                  {!collapsed ? 'Thu gọn menu' : null}
                </Button>
              </Tooltip>
            </div>
          </div>
        </Sider>
      ) : null}

      {/* Mobile Navigation Drawer */}
      <Drawer
        placement="left"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={272}
        styles={{
          body: { padding: 0, display: 'flex', flexDirection: 'column', height: '100%' },
          header: { display: 'none' },
        }}
      >
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingInline: 16,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            flexShrink: 0,
          }}
        >
          <Link
            to={homePath}
            onClick={() => setDrawerOpen(false)}
            className="flex min-w-0 items-center gap-2.5 no-underline"
          >
            <DnuBrandMark size="sm" variant="orange" />
            <div className="min-w-0 leading-tight">
              <div
                className="truncate text-[14px] font-bold tracking-tight"
                style={{ color: token.colorText }}
              >
                DNU <span style={{ color: token.colorPrimary }}>{brandAccent}</span>
              </div>
              <div className="truncate text-[11px]" style={{ color: token.colorTextTertiary }}>
                Đại học Đại Nam
              </div>
            </div>
          </Link>
          <Button
            type="text"
            size="small"
            icon={<CloseOutlined />}
            aria-label="Đóng thanh điều hướng"
            onClick={() => setDrawerOpen(false)}
          />
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          <Menu
            mode="inline"
            selectedKeys={selectedKey}
            items={menuItems}
            onClick={handleMenuClick}
            className="dnu-portal-menu"
            style={{ borderInlineEnd: 0, background: 'transparent' }}
          />
        </div>

        <div
          style={{
            borderTop: `1px solid ${token.colorBorderSecondary}`,
            padding: 12,
            flexShrink: 0,
          }}
        >
          <div className="mb-2.5 flex items-center gap-2.5 px-1">
            {avatarElement}
            <div className="min-w-0 flex-1 leading-tight">
              <Text strong ellipsis style={{ display: 'block', fontSize: 13 }}>
                {user?.fullName || 'Người dùng DNU'}
              </Text>
              <Text type="secondary" ellipsis style={{ display: 'block', fontSize: 11 }}>
                {roleSubtitle}
              </Text>
            </div>
            {isStudent ? (
              <Tag
                color="gold"
                bordered={false}
                icon={<CrownOutlined />}
                style={{ marginInlineEnd: 0, fontSize: 11 }}
              >
                <span className="tabular-nums">{user?.reputationScore ?? 100}</span>
              </Tag>
            ) : null}
          </div>
          <Space direction="vertical" size={6} style={{ width: '100%' }}>
            <Button
              block
              icon={<UserOutlined />}
              onClick={() => {
                setDrawerOpen(false);
                navigate(profilePath);
              }}
            >
              Hồ sơ cá nhân
            </Button>
            <Button
              block
              danger
              icon={<LogoutOutlined />}
              onClick={() => void handleLogout()}
            >
              Đăng xuất
            </Button>
          </Space>
        </div>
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
          {/* Left: Mobile Drawer Trigger + Hierarchical Breadcrumb */}
          <div className="flex min-w-0 items-center gap-2.5">
            {!isDesktop ? (
              <Button
                type="text"
                icon={<MenuOutlined style={{ fontSize: 17 }} />}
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
            ) : null}

            <div className="hidden min-w-0 sm:block">
              <Breadcrumb items={breadcrumbItems} />
            </div>
            <Text
              strong
              ellipsis
              className="sm:hidden"
              style={{ fontSize: 14, maxWidth: 180 }}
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
                {avatarElement}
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
                        icon={<CrownOutlined />}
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
                />
              </button>
            </Dropdown>
          </Space>
        </Header>

        {/* Main Scrollable Content */}
        <Content className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-5 lg:px-7 lg:py-6">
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
