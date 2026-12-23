import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CrownOutlined,
  DownloadOutlined,
  EditOutlined,
  EllipsisOutlined,
  ExportOutlined,
  FileTextOutlined,
  PlusOutlined,
  QrcodeOutlined,
  ScanOutlined,
  SendOutlined,
  StopOutlined,
  TeamOutlined,
  UploadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Divider,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { MenuProps, TableColumnsType } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { DnuPageHeader } from '@/components/ui/DnuPageHeader';
import { EventLocationMap } from '@/components/ui/EventLocationMap';
import { drlApi } from '@/features/drl/api';
import { SemesterItem } from '@/features/drl/types';
import { hasEventPermission } from '@/features/event-permissions/types';
import { eventsApi } from '@/features/events/api';
import {
  AssignableStaffItem,
  DrlCategoryItem,
  EventStatus,
  EventSummary,
  FacultyCatalogItem,
  UpsertEventPayload,
} from '@/features/events/types';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { DEFAULT_CAMPUS_COORDS } from '@/utils/geo';
import { getEventStatusLabel } from '@/utils/labels';
import { useDebounce } from '@/utils/useDebounce';

const { Text } = Typography;

type StatusFilterKey = 'ALL' | EventStatus;

const STATUS_BADGE_META: Record<
  EventStatus,
  { color: string; badgeStatus: 'default' | 'warning' | 'success' | 'error' | 'processing' }
> = {
  Draft: { color: 'default', badgeStatus: 'default' },
  Pending: { color: 'warning', badgeStatus: 'warning' },
  Approved: { color: 'success', badgeStatus: 'success' },
  Rejected: { color: 'error', badgeStatus: 'error' },
  Cancelled: { color: 'default', badgeStatus: 'default' },
  Completed: { color: 'blue', badgeStatus: 'processing' },
};

interface EventDrawerFormValues {
  title: string;
  description: string;
  facultyId: string;
  managerUserId?: string;
  drlCategoryId: string;
  semesterId?: string;
  scannerUserIds: string[];
  startTime: Dayjs;
  endTime: Dayjs;
  registrationDeadline: Dayjs;
  locationName: string;
  checkInRadiusMeters: number;
  latitude?: number | null;
  longitude?: number | null;
  maxCapacity: number;
  vipCapacity: number;
  drlPoints: number;
  posterUrl?: string;
  requireCheckOut: boolean;
}

export function OrganizerEventsPage() {
  const { token } = theme.useToken();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'Admin';
  const routePrefix = isAdmin ? '/admin' : '/manager';

  const [searchParams, setSearchParams] = useSearchParams();
  const [eventForm] = Form.useForm<EventDrawerFormValues>();
  const [cancelForm] = Form.useForm<{ reason: string }>();
  const posterInputRef = useRef<HTMLInputElement>(null);

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [categories, setCategories] = useState<DrlCategoryItem[]>([]);
  const [faculties, setFaculties] = useState<FacultyCatalogItem[]>([]);
  const [semesters, setSemesters] = useState<SemesterItem[]>([]);
  const [assignableManagers, setAssignableManagers] = useState<AssignableStaffItem[]>([]);
  const [assignableScanners, setAssignableScanners] = useState<AssignableStaffItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('ALL');

  // Create / Edit Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const saveAsDraftRef = useRef(false);

  // Watched fields for live map sync
  const watchedLat = Form.useWatch('latitude', eventForm);
  const watchedLng = Form.useWatch('longitude', eventForm);
  const watchedRadius = Form.useWatch('checkInRadiusMeters', eventForm);
  const watchedLocationName = Form.useWatch('locationName', eventForm);

  // Quick Scanner Assignment Modal
  const [scannerModalEvent, setScannerModalEvent] = useState<EventSummary | null>(null);
  const [scannerSearch, setScannerSearch] = useState('');
  const [selectedModalScannerIds, setSelectedModalScannerIds] = useState<string[]>([]);
  const [loadingScannerModal, setLoadingScannerModal] = useState(false);
  const [savingScanners, setSavingScanners] = useState(false);

  // Submit / Cancel lifecycle state
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EventSummary | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [myEvents, cats, facs, sems, scanners, managers] = await Promise.all([
        eventsApi.getMyEvents(),
        eventsApi.listDrlCategories(),
        eventsApi.listFaculties(),
        eventsApi.listSemesters(),
        eventsApi.listAssignableScanners().catch(() => []),
        isAdmin ? eventsApi.listAssignableManagers().catch(() => []) : Promise.resolve([]),
      ]);
      setEvents(myEvents);
      setCategories(cats);
      setFaculties(facs);
      setSemesters(sems);
      setAssignableScanners(scanners);
      setAssignableManagers(managers);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách sự kiện.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateDrawer = useCallback(() => {
    const start = dayjs().add(3, 'day').hour(8).minute(0).second(0);
    const end = start.add(3, 'hour');
    const deadline = start.subtract(1, 'day');
    setEditingId(null);
    saveAsDraftRef.current = false;
    eventForm.setFieldsValue({
      title: '',
      description: '',
      posterUrl: '',
      startTime: start,
      endTime: end,
      registrationDeadline: deadline,
      locationName: 'Hội trường A1 — Đại học Đại Nam',
      latitude: DEFAULT_CAMPUS_COORDS.lat,
      longitude: DEFAULT_CAMPUS_COORDS.lng,
      checkInRadiusMeters: 150,
      maxCapacity: 100,
      vipCapacity: 0,
      drlPoints: 5,
      requireCheckOut: false,
      facultyId: user?.facultyId || faculties[0]?.id || '',
      managerUserId: isAdmin ? assignableManagers[0]?.id || undefined : undefined,
      scannerUserIds: assignableScanners[0] ? [assignableScanners[0].id] : [],
      drlCategoryId: categories[0]?.id || '',
      semesterId: semesters.find((s) => s.isCurrent && !s.isLocked)?.id || undefined,
    });
    setDrawerOpen(true);
  }, [
    assignableManagers,
    assignableScanners,
    categories,
    eventForm,
    faculties,
    isAdmin,
    semesters,
    user?.facultyId,
  ]);

  const shouldAutoCreate = searchParams.get('create') === '1';
  useEffect(() => {
    if (!shouldAutoCreate || loading) return;
    openCreateDrawer();
    const next = new URLSearchParams(searchParams);
    next.delete('create');
    setSearchParams(next, { replace: true });
  }, [shouldAutoCreate, loading, openCreateDrawer, searchParams, setSearchParams]);

  // Populate default master-data fields if the Create Drawer was opened before reference lists resolved
  useEffect(() => {
    if (!drawerOpen || editingId) return;
    const current = eventForm.getFieldsValue([
      'drlCategoryId',
      'facultyId',
      'semesterId',
      'managerUserId',
      'scannerUserIds',
    ]);
    const patch: Partial<EventDrawerFormValues> = {};
    if (!current.drlCategoryId && categories[0]?.id) {
      patch.drlCategoryId = categories[0].id;
    }
    if (!current.facultyId && (user?.facultyId || faculties[0]?.id)) {
      patch.facultyId = user?.facultyId || faculties[0]?.id;
    }
    if (!current.semesterId) {
      const activeSem = semesters.find((s) => s.isCurrent && !s.isLocked)?.id;
      if (activeSem) patch.semesterId = activeSem;
    }
    if (isAdmin && !current.managerUserId && assignableManagers[0]?.id) {
      patch.managerUserId = assignableManagers[0].id;
    }
    if (
      (!current.scannerUserIds || current.scannerUserIds.length === 0) &&
      assignableScanners[0]?.id
    ) {
      patch.scannerUserIds = [assignableScanners[0].id];
    }
    if (Object.keys(patch).length > 0) {
      eventForm.setFieldsValue(patch);
    }
  }, [
    drawerOpen,
    editingId,
    categories,
    faculties,
    semesters,
    assignableManagers,
    assignableScanners,
    isAdmin,
    user?.facultyId,
    eventForm,
  ]);

  async function openEditDrawer(id: string) {
    try {
      const detail = await eventsApi.getById(id);
      setEditingId(detail.id);
      saveAsDraftRef.current = false;
      eventForm.setFieldsValue({
        title: detail.title,
        description: detail.description,
        posterUrl: detail.posterUrl || '',
        startTime: dayjs(detail.startTime),
        endTime: dayjs(detail.endTime),
        registrationDeadline: dayjs(detail.registrationDeadline),
        locationName: detail.locationName,
        latitude: detail.latitude ?? null,
        longitude: detail.longitude ?? null,
        checkInRadiusMeters: detail.checkInRadiusMeters,
        maxCapacity: detail.maxCapacity,
        vipCapacity: detail.vipCapacity ?? 0,
        drlPoints: detail.drlPoints,
        requireCheckOut: detail.requireCheckOut,
        facultyId: detail.facultyId,
        managerUserId: detail.managerUserId,
        scannerUserIds: (detail.assignedScanners ?? []).map((s) => s.userId),
        drlCategoryId: detail.drlCategoryId,
        semesterId: detail.semesterId || undefined,
      });
      setDrawerOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chi tiết sự kiện.');
    }
  }

  async function openScannerAssignModal(ev: EventSummary) {
    setScannerModalEvent(ev);
    setScannerSearch('');
    setLoadingScannerModal(true);
    try {
      const detail = await eventsApi.getById(ev.id);
      setSelectedModalScannerIds((detail.assignedScanners ?? []).map((s) => s.userId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách người soát vé.');
      setScannerModalEvent(null);
    } finally {
      setLoadingScannerModal(false);
    }
  }

  async function handleSaveScannerAssignments() {
    if (!scannerModalEvent) return;
    setSavingScanners(true);
    try {
      await eventsApi.assignScanners(scannerModalEvent.id, selectedModalScannerIds);
      toast.success(
        `Đã cập nhật ${selectedModalScannerIds.length} Người Soát Vé cho "${scannerModalEvent.title}".`
      );
      setScannerModalEvent(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể phân công Người Soát Vé.');
    } finally {
      setSavingScanners(false);
    }
  }

  function handleMapLocationChange(lat: number, lng: number) {
    eventForm.setFieldsValue({
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
    });
  }

  async function handlePosterFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPoster(true);
    try {
      const url = await eventsApi.uploadPoster(file);
      eventForm.setFieldValue('posterUrl', url);
      toast.success('Đã tải ảnh bìa sự kiện lên máy chủ.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tải ảnh bìa thất bại.');
    } finally {
      setUploadingPoster(false);
      e.target.value = '';
    }
  }

  async function handleSubmitEvent(values: EventDrawerFormValues) {
    setSaving(true);
    try {
      const payload: UpsertEventPayload = {
        title: values.title.trim(),
        description: values.description.trim(),
        posterUrl: values.posterUrl?.trim() || null,
        startTime: values.startTime.toISOString(),
        endTime: values.endTime.toISOString(),
        registrationDeadline: values.registrationDeadline.toISOString(),
        locationName: values.locationName.trim(),
        latitude: values.latitude != null ? Number(values.latitude) : null,
        longitude: values.longitude != null ? Number(values.longitude) : null,
        checkInRadiusMeters: Number(values.checkInRadiusMeters) || 150,
        maxCapacity: Number(values.maxCapacity),
        vipCapacity: Math.max(0, Number(values.vipCapacity) || 0),
        drlPoints: Number(values.drlPoints),
        requireCheckOut: Boolean(values.requireCheckOut),
        facultyId: values.facultyId || null,
        managerUserId: isAdmin ? values.managerUserId || null : null,
        scannerUserIds: values.scannerUserIds ?? [],
        drlCategoryId: values.drlCategoryId,
        saveAsDraft: editingId ? undefined : saveAsDraftRef.current,
        semesterId: values.semesterId || null,
      };

      if (editingId) {
        const updated = await eventsApi.update(editingId, payload);
        toast.success(
          updated.status === 'Pending'
            ? 'Đã cập nhật sự kiện (đã chuyển về trạng thái Chờ duyệt).'
            : 'Cập nhật sự kiện thành công.'
        );
      } else {
        const created = await eventsApi.create(payload);
        toast.success(
          created.status === 'Draft'
            ? 'Đã lưu bản nháp sự kiện thành công.'
            : created.status === 'Approved'
              ? 'Đã tạo & công bố sự kiện thành công (đã phân công Chủ nhiệm SK).'
              : 'Đã gửi đề xuất sự kiện thành công (trạng thái Chờ duyệt).'
        );
      }
      setDrawerOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu sự kiện thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitForApproval(ev: EventSummary) {
    setSubmittingId(ev.id);
    try {
      await eventsApi.submitEvent(ev.id);
      toast.success(`Đã gửi sự kiện "${ev.title}" chờ Phòng CTSV phê duyệt.`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể gửi duyệt sự kiện.');
    } finally {
      setSubmittingId(null);
    }
  }

  async function handleCancelEventFinish(values: { reason: string }) {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await eventsApi.cancelEvent(cancelTarget.id, values.reason.trim());
      toast.success(`Đã hủy sự kiện "${cancelTarget.title}" và thông báo đến sinh viên.`);
      setCancelTarget(null);
      cancelForm.resetFields();
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Hủy sự kiện thất bại.');
    } finally {
      setCancelling(false);
    }
  }

  async function handleExportExcel(eventId: string, title: string) {
    try {
      await drlApi.downloadEventExcel(eventId, `DRL_${title.slice(0, 30)}.xlsx`);
      toast.success('Đã tải xuống tệp Excel điểm rèn luyện.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không xuất được Excel.');
    }
  }

  const countByStatus = useMemo(() => {
    const counts: Record<string, number> = { ALL: events.length };
    for (const ev of events) {
      counts[ev.status] = (counts[ev.status] || 0) + 1;
    }
    return counts;
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== 'ALL' && ev.status !== statusFilter) return false;
      if (
        q &&
        !ev.title.toLowerCase().includes(q) &&
        !ev.facultyName.toLowerCase().includes(q) &&
        !ev.managerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [events, statusFilter, debouncedSearch]);

  const filteredModalScanners = useMemo(() => {
    const q = scannerSearch.trim().toLowerCase();
    if (!q) return assignableScanners;
    return assignableScanners.filter(
      (sc) =>
        sc.fullName.toLowerCase().includes(q) ||
        sc.email.toLowerCase().includes(q) ||
        (sc.studentCode ?? '').toLowerCase().includes(q)
    );
  }, [assignableScanners, scannerSearch]);

  const statusCards: Array<{ key: StatusFilterKey; label: string; count: number; accent?: string }> =
    useMemo(
      () => [
        { key: 'ALL', label: 'Tất cả', count: countByStatus.ALL ?? 0 },
        { key: 'Approved', label: 'Đang mở', count: countByStatus.Approved ?? 0, accent: '#16A34A' },
        { key: 'Pending', label: 'Chờ duyệt', count: countByStatus.Pending ?? 0, accent: '#D97706' },
        { key: 'Draft', label: 'Bản nháp', count: countByStatus.Draft ?? 0, accent: '#6B7280' },
        { key: 'Completed', label: 'Hoàn thành', count: countByStatus.Completed ?? 0, accent: '#0284C7' },
        { key: 'Rejected', label: 'Từ chối', count: countByStatus.Rejected ?? 0, accent: '#DC2626' },
        { key: 'Cancelled', label: 'Đã hủy', count: countByStatus.Cancelled ?? 0, accent: '#9CA3AF' },
      ],
      [countByStatus]
    );

  const columns: TableColumnsType<EventSummary> = [
    {
      title: 'Sự kiện & Đơn vị',
      key: 'event',
      render: (_, ev) => (
        <div className="min-w-[250px] space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              to={`${routePrefix}/events/${ev.id}/registrations`}
              className="text-[13.5px] font-semibold no-underline hover:underline"
              style={{ color: token.colorText }}
            >
              {ev.title}
            </Link>
          </div>
          <Space size={6} wrap>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {ev.facultyName}
            </Text>
            <Tag color="orange" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
              +{ev.drlPoints} ĐRL
            </Tag>
            {ev.semesterCode ? (
              <Tag bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                {ev.semesterCode}
              </Tag>
            ) : null}
            {ev.requireCheckOut ? (
              <Tag color="warning" bordered={false} style={{ marginInlineEnd: 0, fontSize: 11 }}>
                2 lượt
              </Tag>
            ) : null}
          </Space>
          {ev.status === 'Rejected' && ev.rejectionReason ? (
            <Text type="danger" style={{ display: 'block', fontSize: 11.5 }}>
              Lý do từ chối: {ev.rejectionReason}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      title: 'Thời gian & Địa điểm',
      key: 'schedule',
      width: 220,
      render: (_, ev) => (
        <div className="space-y-0.5 text-xs">
          <div className="tabular-nums font-medium">{formatDateTime(ev.startTime)}</div>
          <Text type="secondary" ellipsis style={{ display: 'block', maxWidth: 200, fontSize: 12 }}>
            {ev.locationName}
          </Text>
        </div>
      ),
    },
    {
      title: 'Sức chứa',
      key: 'capacity',
      width: 150,
      render: (_, ev) => (
        <Space direction="vertical" size={4}>
          <Text className="tabular-nums" style={{ fontSize: 12.5 }}>
            SV: <strong>{ev.registeredCount}</strong>/{ev.maxCapacity}
          </Text>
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
      ),
    },
    {
      title: 'Phụ trách & Soát vé',
      key: 'staff',
      width: 190,
      render: (_, ev) => {
        const needsScanners = ev.status === 'Approved' && ev.assignedScannerCount === 0;
        return (
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-1.5 font-medium">
              <UserOutlined aria-hidden="true" style={{ color: token.colorPrimary }} />
              <span className="truncate">{ev.managerName}</span>
            </div>
            <Tag
              color={needsScanners ? 'warning' : 'success'}
              bordered={false}
              icon={<ScanOutlined aria-hidden="true" />}
              style={{ marginInlineEnd: 0, fontSize: 11 }}
            >
              {needsScanners ? 'Chưa gán Soát vé' : `${ev.assignedScannerCount} Soát vé`}
            </Tag>
          </div>
        );
      },
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: EventStatus) => {
        const meta = STATUS_BADGE_META[status];
        return <Badge status={meta.badgeStatus} text={getEventStatusLabel(status)} />;
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 270,
      align: 'right',
      render: (_, ev) => {
        const isDraftOrRejected = ev.status === 'Draft' || ev.status === 'Rejected';
        const isPending = ev.status === 'Pending';
        const isApproved = ev.status === 'Approved';
        const isCompleted = ev.status === 'Completed';
        const isCancelled = ev.status === 'Cancelled';

        const perms = ev.myEffectivePermissions;
        const canEdit = isAdmin || !perms || hasEventPermission(perms, 'EditEvent');
        const canManagePermissions =
          isAdmin || !perms || hasEventPermission(perms, 'ManagePermissions');
        const canProjectQr = isAdmin || !perms || hasEventPermission(perms, 'ProjectLiveQr');
        const canManageRegs =
          isAdmin || !perms || hasEventPermission(perms, 'ManageRegistrationsAndAppeals');
        const canManageVip = isAdmin || !perms || hasEventPermission(perms, 'ManageVip');
        const canOpenManageHub = canManageRegs || canManageVip || canManagePermissions;

        let primaryAction: React.ReactNode = null;
        let secondaryAction: React.ReactNode = null;

        if (isApproved) {
          if (canOpenManageHub) {
            primaryAction = (
              <Link to={`${routePrefix}/events/${ev.id}/registrations`}>
                <Button type="primary" size="small" icon={<TeamOutlined aria-hidden="true" />}>
                  Điều hành
                </Button>
              </Link>
            );
          }
          if (canProjectQr) {
            secondaryAction = (
              <Link to={`${routePrefix}/events/${ev.id}/live-qr`}>
                <Button size="small" icon={<QrcodeOutlined aria-hidden="true" />}>
                  Chiếu QR
                </Button>
              </Link>
            );
          }
        } else if (isDraftOrRejected) {
          if (canEdit) {
            primaryAction = (
              <Button
                type="primary"
                size="small"
                icon={<SendOutlined aria-hidden="true" />}
                loading={submittingId === ev.id}
                onClick={() => void handleSubmitForApproval(ev)}
              >
                Gửi duyệt
              </Button>
            );
            secondaryAction = (
              <Button
                size="small"
                icon={<EditOutlined aria-hidden="true" />}
                onClick={() => void openEditDrawer(ev.id)}
              >
                Sửa
              </Button>
            );
          }
        } else if (isPending) {
          if (canOpenManageHub) {
            primaryAction = (
              <Link to={`${routePrefix}/events/${ev.id}/registrations`}>
                <Button size="small" icon={<TeamOutlined aria-hidden="true" />}>
                  Điều hành
                </Button>
              </Link>
            );
          }
          if (canEdit) {
            secondaryAction = (
              <Button
                size="small"
                icon={<EditOutlined aria-hidden="true" />}
                onClick={() => void openEditDrawer(ev.id)}
              >
                Sửa
              </Button>
            );
          }
        } else if (isCompleted) {
          if (canManageRegs) {
            primaryAction = (
              <Button
                type="primary"
                size="small"
                icon={<DownloadOutlined aria-hidden="true" />}
                onClick={() => void handleExportExcel(ev.id, ev.title)}
              >
                Xuất ĐRL
              </Button>
            );
          }
          if (canOpenManageHub) {
            secondaryAction = (
              <Link to={`${routePrefix}/events/${ev.id}/registrations`}>
                <Button size="small" icon={<TeamOutlined aria-hidden="true" />}>
                  Điều hành
                </Button>
              </Link>
            );
          }
        } else if (canOpenManageHub) {
          primaryAction = (
            <Link to={`${routePrefix}/events/${ev.id}/registrations`}>
              <Button size="small" icon={<TeamOutlined aria-hidden="true" />}>
                Điều hành
              </Button>
            </Link>
          );
        }

        const menuItems: MenuProps['items'] = [];

        if (!isCancelled && !isCompleted && canManagePermissions) {
          menuItems.push({
            key: 'assign-scanners',
            icon: <ScanOutlined aria-hidden="true" />,
            label: `Phân công Soát vé (${ev.assignedScannerCount})`,
            onClick: () => void openScannerAssignModal(ev),
          });
        }
        if (isApproved && canEdit) {
          menuItems.push({
            key: 'edit',
            icon: <EditOutlined aria-hidden="true" />,
            label: 'Chỉnh sửa sự kiện',
            onClick: () => void openEditDrawer(ev.id),
          });
        }
        if (isApproved && canManageRegs) {
          menuItems.push({
            key: 'export-excel',
            icon: <DownloadOutlined aria-hidden="true" />,
            label: 'Xuất Excel ĐRL',
            onClick: () => void handleExportExcel(ev.id, ev.title),
          });
        }
        if (isApproved || isCompleted) {
          menuItems.push({
            key: 'preview-student',
            icon: <ExportOutlined aria-hidden="true" />,
            label: <Link to={`/events/${ev.id}`}>Xem trên Cổng SV</Link>,
          });
        }
        if ((isDraftOrRejected || isPending || isApproved) && canEdit) {
          if (menuItems.length > 0) menuItems.push({ type: 'divider' });
          menuItems.push({
            key: 'cancel',
            icon: <StopOutlined aria-hidden="true" />,
            label: isPending ? 'Hủy đề xuất' : 'Hủy sự kiện',
            danger: true,
            onClick: () => {
              setCancelTarget(ev);
              cancelForm.resetFields();
            },
          });
        }

        return (
          <Space size={6}>
            {primaryAction}
            {secondaryAction}
            {menuItems.length > 0 ? (
              <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
                <Button
                  size="small"
                  aria-label={`Thêm thao tác cho ${ev.title}`}
                  icon={<EllipsisOutlined aria-hidden="true" />}
                />
              </Dropdown>
            ) : null}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Standardized Enterprise Page Header */}
      <DnuPageHeader
        title={isAdmin ? 'Quản lý sự kiện' : 'Sự kiện phụ trách'}
        subtitle={
          isAdmin
            ? 'Tạo sự kiện cấp Trường / Khoa, phân công Chủ nhiệm Sự kiện, bố trí Người Soát Vé và xuất báo cáo ĐRL.'
            : 'Quản lý sự kiện được phân công, bố trí Người Soát Vé, chiếu QR động 30s và xuất báo cáo ĐRL.'
        }
        extra={
          <Button
            type="primary"
            size="middle"
            icon={<PlusOutlined aria-hidden="true" />}
            onClick={openCreateDrawer}
          >
            {isAdmin ? 'Tạo & Phân công sự kiện' : 'Đề xuất sự kiện mới'}
          </Button>
        }
      />

      {/* Interactive Status Filter Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
        {statusCards.map((item) => {
          const isSelected = statusFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatusFilter(item.key)}
              aria-pressed={isSelected}
              className="flex cursor-pointer flex-col items-start justify-between rounded-lg px-3.5 py-2.5 text-left transition-colors"
              style={{
                background: isSelected ? token.colorPrimaryBg : token.colorBgContainer,
                border: `1px solid ${isSelected ? token.colorPrimary : token.colorBorderSecondary}`,
              }}
            >
              <span
                className="text-xs font-medium"
                style={{ color: isSelected ? token.colorPrimary : token.colorTextSecondary }}
              >
                {item.label}
              </span>
              <span
                className="mt-1 text-xl font-bold leading-none tabular-nums"
                style={{
                  color: isSelected
                    ? token.colorPrimary
                    : item.accent ?? token.colorText,
                }}
              >
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Search Bar */}
      <Card size="small" styles={{ body: { padding: 12 } }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Input.Search
            allowClear
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo tên sự kiện, Khoa hoặc Chủ nhiệm..."
            style={{ maxWidth: 420 }}
          />
          <Space size={8}>
            <Text type="secondary" className="text-xs tabular-nums">
              Hiển thị <strong>{filteredEvents.length}</strong> / {events.length} sự kiện
            </Text>
            {searchInput || statusFilter !== 'ALL' ? (
              <Button
                type="link"
                size="small"
                onClick={() => {
                  setSearchInput('');
                  setStatusFilter('ALL');
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : null}
          </Space>
        </div>
      </Card>

      {/* Enterprise Data Table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table<EventSummary>
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={filteredEvents}
          pagination={
            filteredEvents.length > 10
              ? {
                  pageSize: 10,
                  showSizeChanger: false,
                  showTotal: (t, r) => `${r[0]}–${r[1]} / ${t} sự kiện`,
                }
              : false
          }
          scroll={{ x: 1080 }}
          size="middle"
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  events.length === 0
                    ? 'Chưa có sự kiện nào được phân công hoặc khởi tạo.'
                    : 'Không tìm thấy sự kiện nào khớp với bộ lọc hiện tại.'
                }
              />
            ),
          }}
        />
      </Card>

      {/* Create / Edit Event Drawer (720px) — keeps E2E input[type="text"] order: 0=title, 1=locationName */}
      <Drawer
        open={drawerOpen}
        onClose={() => {
          if (!saving) setDrawerOpen(false);
        }}
        width={720}
        destroyOnClose
        maskClosable={!saving}
        title={editingId ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button disabled={saving} onClick={() => setDrawerOpen(false)}>
              Đóng
            </Button>
            {!editingId ? (
              <Button
                icon={<FileTextOutlined aria-hidden="true" />}
                loading={saving && saveAsDraftRef.current}
                disabled={saving}
                onClick={() => {
                  saveAsDraftRef.current = true;
                  eventForm.submit();
                }}
              >
                Lưu bản nháp
              </Button>
            ) : null}
            <Button
              type="primary"
              loading={saving && !saveAsDraftRef.current}
              disabled={saving}
              onClick={() => {
                saveAsDraftRef.current = false;
                eventForm.submit();
              }}
            >
              {editingId
                ? 'Lưu thay đổi'
                : isAdmin
                  ? 'Tạo & Công bố ngay'
                  : 'Gửi đề xuất phê duyệt'}
            </Button>
          </div>
        }
      >
        <Form<EventDrawerFormValues>
          form={eventForm}
          layout="vertical"
          requiredMark="optional"
          onFinish={(values) => void handleSubmitEvent(values)}
        >
          {/* input[type="text"] #0: Event Title */}
          <Form.Item
            name="title"
            label="Tên sự kiện"
            rules={[{ required: true, message: 'Vui lòng nhập tên sự kiện.' }]}
          >
            <Input type="text" placeholder="VD: Hội thảo AI & Kỹ nghệ Phần mềm DNU 2026" />
          </Form.Item>

          {/* textarea #0: Event Description */}
          <Form.Item
            name="description"
            label="Mô tả chi tiết"
            rules={[{ required: true, message: 'Vui lòng nhập mô tả sự kiện.' }]}
          >
            <Input.TextArea
              rows={3}
              placeholder="Nội dung chương trình, đối tượng tham dự, diễn giả và yêu cầu..."
            />
          </Form.Item>

          {/* input[type="text"] #1: Location Name */}
          <Row gutter={12}>
            <Col xs={24} sm={16}>
              <Form.Item
                name="locationName"
                label="Địa điểm / Hội trường"
                rules={[{ required: true, message: 'Vui lòng nhập địa điểm tổ chức.' }]}
              >
                <Input type="text" placeholder="Hội trường GD1 — Số 1 Phố Xốm, Hà Đông" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="checkInRadiusMeters"
                label="Bán kính GPS (m)"
                rules={[{ required: true, message: 'Nhập bán kính.' }]}
              >
                <InputNumber min={10} max={5000} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="facultyId"
                label="Khoa / Đơn vị chủ trì"
                rules={[{ required: true, message: 'Vui lòng chọn Khoa / Đơn vị.' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chọn Khoa / Đơn vị"
                  options={faculties.map((f) => ({
                    value: f.id,
                    label: `${f.code} — ${f.name}`,
                  }))}
                />
              </Form.Item>
            </Col>

            {isAdmin ? (
              <Col xs={24} sm={12}>
                <Form.Item
                  name="managerUserId"
                  label="Phân công Chủ nhiệm Sự kiện"
                  rules={[{ required: true, message: 'Vui lòng chọn Chủ nhiệm Sự kiện.' }]}
                >
                  <Select
                    showSearch
                    optionFilterProp="label"
                    placeholder="Chọn Chủ nhiệm Sự kiện"
                    options={assignableManagers.map((m) => ({
                      value: m.id,
                      label: `${m.fullName} (${m.facultyName || m.email})`,
                    }))}
                  />
                </Form.Item>
              </Col>
            ) : null}

            <Col xs={24} sm={12}>
              <Form.Item
                name="drlCategoryId"
                label="Tiêu chí ĐRL"
                rules={[{ required: true, message: 'Vui lòng chọn tiêu chí ĐRL.' }]}
              >
                <Select
                  placeholder="Chọn tiêu chí ĐRL"
                  options={categories.map((c) => ({
                    value: c.id,
                    label: `${c.code} — ${c.name} (Tối đa ${c.maxPoints}đ)`,
                  }))}
                />
              </Form.Item>
            </Col>

            <Col xs={24} sm={12}>
              <Form.Item name="semesterId" label="Học kỳ ĐRL">
                <Select
                  allowClear
                  placeholder="Tự động theo ngày bắt đầu"
                  options={semesters.map((s) => ({
                    value: s.id,
                    disabled: s.isLocked,
                    label: `${s.code} — ${s.name}${s.isCurrent ? ' (Hiện tại)' : ''}${s.isLocked ? ' [Đã chốt sổ]' : ''}`,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="startTime"
                label="Thời gian bắt đầu"
                rules={[{ required: true, message: 'Chọn giờ bắt đầu.' }]}
              >
                <DatePicker
                  showTime={{ format: 'HH:mm' }}
                  format="DD/MM/YYYY HH:mm"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="endTime"
                label="Thời gian kết thúc"
                rules={[{ required: true, message: 'Chọn giờ kết thúc.' }]}
              >
                <DatePicker
                  showTime={{ format: 'HH:mm' }}
                  format="DD/MM/YYYY HH:mm"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="registrationDeadline"
                label="Hạn đăng ký"
                rules={[{ required: true, message: 'Chọn hạn đăng ký.' }]}
              >
                <DatePicker
                  showTime={{ format: 'HH:mm' }}
                  format="DD/MM/YYYY HH:mm"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="maxCapacity"
                label="Sức chứa Sinh viên"
                rules={[{ required: true, message: 'Nhập sức chứa.' }]}
              >
                <InputNumber min={1} max={10000} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="vipCapacity"
                label="Quỹ ghế VIP / Đại biểu"
                extra="Nhập 0 nếu không tách khu VIP"
              >
                <InputNumber min={0} max={500} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="drlPoints"
                label="Điểm ĐRL"
                rules={[{ required: true, message: 'Nhập điểm ĐRL.' }]}
              >
                <InputNumber min={0} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          {assignableScanners.length > 0 ? (
            <Form.Item name="scannerUserIds" label="Bố trí Người Soát Vé tại cổng hội trường">
              <Select
                mode="multiple"
                allowClear
                optionFilterProp="label"
                placeholder="Chọn nhân sự soát vé QR"
                options={assignableScanners.map((sc) => ({
                  value: sc.id,
                  label: `${sc.fullName}${sc.studentCode ? ` (${sc.studentCode})` : ''}`,
                }))}
              />
            </Form.Item>
          ) : null}

          <Divider orientation="left" plain style={{ marginBlock: 12 }}>
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              Tọa độ GPS &amp; Bản đồ điểm danh
            </Text>
          </Divider>

          <div className="mb-4 space-y-3">
            <EventLocationMap
              latitude={watchedLat != null ? Number(watchedLat) : null}
              longitude={watchedLng != null ? Number(watchedLng) : null}
              radiusMeters={Number(watchedRadius) || 150}
              locationName={watchedLocationName || 'Địa điểm sự kiện'}
              editable
              showLocateButton
              onLocationChange={handleMapLocationChange}
              heightClass="h-56"
            />
            <Row gutter={12}>
              <Col xs={12}>
                <Form.Item name="latitude" label="Vĩ độ (Latitude)" style={{ marginBottom: 0 }}>
                  <InputNumber step={0.0001} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={12}>
                <Form.Item name="longitude" label="Kinh độ (Longitude)" style={{ marginBottom: 0 }}>
                  <InputNumber step={0.0001} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>
          </div>

          <Row gutter={12} align="bottom">
            <Col xs={24} sm={16}>
              <Form.Item name="posterUrl" label="Ảnh bìa sự kiện (Đường dẫn hoặc Tải ảnh)">
                <Space.Compact style={{ width: '100%' }}>
                  <Input
                    type="text"
                    placeholder="/assets/dnu/real/hoi-thao-cntt-ai.jpg"
                  />
                  <Button
                    icon={<UploadOutlined aria-hidden="true" />}
                    loading={uploadingPoster}
                    onClick={() => posterInputRef.current?.click()}
                  >
                    Tải ảnh
                  </Button>
                </Space.Compact>
              </Form.Item>
              <input
                ref={posterInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={(e) => void handlePosterFileChange(e)}
              />
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="requireCheckOut"
                label="Điểm danh 2 lượt"
                valuePropName="checked"
              >
                <Switch checkedChildren="Vào & Ra" unCheckedChildren="Chỉ vào" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Drawer>

      {/* Quick Assign TicketScanners Modal */}
      <Modal
        open={Boolean(scannerModalEvent)}
        onCancel={() => {
          if (!savingScanners) setScannerModalEvent(null);
        }}
        centered
        width={520}
        destroyOnClose
        title={
          <div className="leading-tight">
            <div className="text-base font-bold">Phân công Người Soát Vé</div>
            {scannerModalEvent ? (
              <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
                {scannerModalEvent.title}
              </Text>
            ) : null}
          </div>
        }
        okText={`Lưu phân công (${selectedModalScannerIds.length})`}
        cancelText="Đóng"
        confirmLoading={savingScanners}
        okButtonProps={{ disabled: loadingScannerModal }}
        onOk={() => void handleSaveScannerAssignments()}
      >
        {loadingScannerModal ? (
          <div className="flex justify-center py-8">
            <Spin tip="Đang tải danh sách nhân sự soát vé..." />
          </div>
        ) : assignableScanners.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Chưa có tài khoản Người Soát Vé đang hoạt động trong hệ thống."
          />
        ) : (
          <div className="space-y-3 pt-2">
            <Input.Search
              allowClear
              placeholder="Tìm nhân sự theo tên, mã hoặc email..."
              value={scannerSearch}
              onChange={(e) => setScannerSearch(e.target.value)}
            />
            <div className="max-h-72 overflow-y-auto pr-1">
              <Checkbox.Group
                style={{ width: '100%' }}
                value={selectedModalScannerIds}
                onChange={(vals) => setSelectedModalScannerIds(vals as string[])}
              >
                <Space direction="vertical" size={8} style={{ width: '100%' }}>
                  {filteredModalScanners.map((sc) => (
                    <div
                      key={sc.id}
                      className="rounded-lg px-3 py-2"
                      style={{
                        border: `1px solid ${token.colorBorderSecondary}`,
                        background: selectedModalScannerIds.includes(sc.id)
                          ? token.colorPrimaryBg
                          : 'transparent',
                      }}
                    >
                      <Checkbox value={sc.id}>
                        <div className="leading-tight">
                          <Text strong style={{ fontSize: 13 }}>
                            {sc.fullName}
                          </Text>
                          {sc.studentCode ? (
                            <Text type="secondary" code style={{ marginLeft: 6, fontSize: 11 }}>
                              {sc.studentCode}
                            </Text>
                          ) : null}
                          <Text type="secondary" style={{ display: 'block', fontSize: 11.5 }}>
                            {sc.email}
                          </Text>
                        </div>
                      </Checkbox>
                    </div>
                  ))}
                </Space>
              </Checkbox.Group>
            </div>
          </div>
        )}
      </Modal>

      {/* Cancel Event Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onCancel={() => {
          if (!cancelling) setCancelTarget(null);
        }}
        centered
        width={480}
        destroyOnClose
        title="Xác nhận hủy sự kiện"
        okText="Xác nhận hủy sự kiện"
        cancelText="Đóng"
        okButtonProps={{ danger: true, loading: cancelling }}
        onOk={() => cancelForm.submit()}
      >
        {cancelTarget ? (
          <div className="space-y-4 pt-2">
            <Alert
              type="warning"
              showIcon
              message={`Hủy sự kiện "${cancelTarget.title}"`}
              description="Thao tác này sẽ hủy toàn bộ vé đã đăng ký mà không trừ điểm uy tín của sinh viên, đồng thời gửi thông báo ngay lập tức."
            />

            <Form<{ reason: string }>
              form={cancelForm}
              layout="vertical"
              requiredMark={false}
              onFinish={(vals) => void handleCancelEventFinish(vals)}
            >
              <Form.Item
                name="reason"
                label="Lý do hủy sự kiện (tối thiểu 10 ký tự)"
                rules={[
                  { required: true, message: 'Vui lòng nhập lý do hủy sự kiện.' },
                  {
                    validator: (_, val: string | undefined) =>
                      !val || val.trim().length >= 10
                        ? Promise.resolve()
                        : Promise.reject(new Error('Lý do hủy sự kiện phải có ít nhất 10 ký tự.')),
                  },
                ]}
              >
                <Input.TextArea
                  rows={3}
                  placeholder="VD: Thay đổi lịch thi học kỳ toàn trường, dời chương trình sang tháng sau..."
                />
              </Form.Item>
            </Form>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
