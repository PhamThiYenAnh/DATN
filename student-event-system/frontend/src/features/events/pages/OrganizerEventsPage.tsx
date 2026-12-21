import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Ban,
  CalendarPlus,
  Check,
  Crown,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  MoreHorizontal,
  QrCode,
  ScanLine,
  Search,
  Send,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EventLocationMap } from '@/components/ui/EventLocationMap';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { eventsApi } from '@/features/events/api';
import {
  AssignableStaffItem,
  DrlCategoryItem,
  EventStatus,
  EventSummary,
  FacultyCatalogItem,
  UpsertEventPayload,
} from '@/features/events/types';
import { drlApi } from '@/features/drl/api';
import { SemesterItem } from '@/features/drl/types';
import { hasEventPermission } from '@/features/event-permissions/types';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatDate';
import { DEFAULT_CAMPUS_COORDS } from '@/utils/geo';
import { getEventStatusLabel } from '@/utils/labels';
import { useDebounce } from '@/utils/useDebounce';

const statusTone: Record<EventStatus, 'neutral' | 'warning' | 'success' | 'danger' | 'brand'> = {
  Draft: 'neutral',
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
  Cancelled: 'neutral',
  Completed: 'brand',
};

const statusLabels: Record<'ALL' | EventStatus, string> = {
  ALL: 'Tất cả',
  Draft: 'Bản nháp',
  Pending: 'Chờ duyệt',
  Approved: 'Đã duyệt',
  Rejected: 'Bị từ chối',
  Completed: 'Hoàn thành',
  Cancelled: 'Đã hủy',
};

const statusFilterOrder: Array<'ALL' | EventStatus> = [
  'ALL',
  'Draft',
  'Pending',
  'Approved',
  'Rejected',
  'Completed',
  'Cancelled',
];

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function OrganizerEventsPage() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'Admin';
  const routePrefix = isAdmin ? '/admin' : '/manager';

  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [categories, setCategories] = useState<DrlCategoryItem[]>([]);
  const [faculties, setFaculties] = useState<FacultyCatalogItem[]>([]);
  const [semesters, setSemesters] = useState<SemesterItem[]>([]);
  const [assignableManagers, setAssignableManagers] = useState<AssignableStaffItem[]>([]);
  const [assignableScanners, setAssignableScanners] = useState<AssignableStaffItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & status filters
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 350);
  const [statusFilter, setStatusFilter] = useState<'ALL' | EventStatus>('ALL');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const saveAsDraftRef = useRef(false);

  // Quick Scanner Assignment Modal
  const [scannerModalEvent, setScannerModalEvent] = useState<EventSummary | null>(null);
  const [selectedModalScannerIds, setSelectedModalScannerIds] = useState<string[]>([]);
  const [loadingScannerModal, setLoadingScannerModal] = useState(false);
  const [savingScanners, setSavingScanners] = useState(false);

  // Submit / Cancel lifecycle state
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EventSummary | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Per-card overflow actions menu
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    posterUrl: '',
    startTime: '',
    endTime: '',
    registrationDeadline: '',
    locationName: '',
    latitude: DEFAULT_CAMPUS_COORDS.lat.toString(),
    longitude: DEFAULT_CAMPUS_COORDS.lng.toString(),
    checkInRadiusMeters: '150',
    maxCapacity: '100',
    vipCapacity: '0',
    drlPoints: '5',
    requireCheckOut: false,
    facultyId: user?.facultyId || '',
    managerUserId: '',
    scannerUserIds: [] as string[],
    drlCategoryId: '',
    semesterId: '',
  });

  async function loadAll() {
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

      if (cats.length > 0 && !form.drlCategoryId) {
        setForm((prev) => ({
          ...prev,
          drlCategoryId: cats[0].id,
          facultyId: prev.facultyId || user?.facultyId || facs[0]?.id || '',
          managerUserId: prev.managerUserId || managers[0]?.id || '',
          semesterId: prev.semesterId || sems.find((s) => s.isCurrent && !s.isLocked)?.id || '',
        }));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách sự kiện.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [isAdmin]);

  const shouldAutoCreate = searchParams.get('create') === '1';
  useEffect(() => {
    if (!shouldAutoCreate || loading) return;
    openCreateModal();
    const next = new URLSearchParams(searchParams);
    next.delete('create');
    setSearchParams(next, { replace: true });
  }, [shouldAutoCreate, loading]);

  useEffect(() => {
    if (!modalOpen && !cancelTarget && !scannerModalEvent && !openMenuId) return;

    function handleMouseDown(e: MouseEvent) {
      if (!openMenuId) return;
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-event-action-menu]')) {
        setOpenMenuId(null);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (openMenuId) {
        setOpenMenuId(null);
      } else if (cancelTarget && !cancelling) {
        setCancelTarget(null);
      } else if (scannerModalEvent && !savingScanners) {
        setScannerModalEvent(null);
      } else if (modalOpen && !saving) {
        setModalOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [modalOpen, saving, cancelTarget, cancelling, scannerModalEvent, savingScanners, openMenuId]);

  const filteredEvents = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== 'ALL' && ev.status !== statusFilter) {
        return false;
      }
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

  const countByStatus = useMemo(() => {
    const counts: Record<string, number> = { ALL: events.length };
    for (const ev of events) {
      counts[ev.status] = (counts[ev.status] || 0) + 1;
    }
    return counts;
  }, [events]);

  function openCreateModal() {
    const start = new Date(Date.now() + 3 * 24 * 3600 * 1000);
    const end = new Date(start.getTime() + 3 * 3600 * 1000);
    const deadline = new Date(start.getTime() - 24 * 3600 * 1000);
    setEditingId(null);
    saveAsDraftRef.current = false;
    setForm({
      title: '',
      description: '',
      posterUrl: '',
      startTime: toLocalInput(start.toISOString()),
      endTime: toLocalInput(end.toISOString()),
      registrationDeadline: toLocalInput(deadline.toISOString()),
      locationName: 'Hội trường A1 — Đại học Đại Nam',
      latitude: DEFAULT_CAMPUS_COORDS.lat.toString(),
      longitude: DEFAULT_CAMPUS_COORDS.lng.toString(),
      checkInRadiusMeters: '150',
      maxCapacity: '100',
      vipCapacity: '0',
      drlPoints: '5',
      requireCheckOut: false,
      facultyId: user?.facultyId || faculties[0]?.id || '',
      managerUserId: isAdmin ? assignableManagers[0]?.id || '' : '',
      scannerUserIds: assignableScanners[0] ? [assignableScanners[0].id] : [],
      drlCategoryId: categories[0]?.id || '',
      semesterId: semesters.find((s) => s.isCurrent && !s.isLocked)?.id || '',
    });
    setModalOpen(true);
  }

  async function openEditModal(id: string) {
    try {
      const detail = await eventsApi.getById(id);
      setEditingId(detail.id);
      saveAsDraftRef.current = false;
      setForm({
        title: detail.title,
        description: detail.description,
        posterUrl: detail.posterUrl || '',
        startTime: toLocalInput(detail.startTime),
        endTime: toLocalInput(detail.endTime),
        registrationDeadline: toLocalInput(detail.registrationDeadline),
        locationName: detail.locationName,
        latitude: detail.latitude?.toString() ?? '',
        longitude: detail.longitude?.toString() ?? '',
        checkInRadiusMeters: detail.checkInRadiusMeters.toString(),
        maxCapacity: detail.maxCapacity.toString(),
        vipCapacity: (detail.vipCapacity ?? 0).toString(),
        drlPoints: detail.drlPoints.toString(),
        requireCheckOut: detail.requireCheckOut,
        facultyId: detail.facultyId,
        managerUserId: detail.managerUserId,
        scannerUserIds: (detail.assignedScanners ?? []).map((s) => s.userId),
        drlCategoryId: detail.drlCategoryId,
        semesterId: detail.semesterId || '',
      });
      setModalOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chi tiết sự kiện.');
    }
  }

  async function openScannerAssignModal(ev: EventSummary) {
    setScannerModalEvent(ev);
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

  async function handleSaveScannerAssignments(e: FormEvent) {
    e.preventDefault();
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

  function toggleFormScanner(scannerId: string) {
    setForm((prev) => ({
      ...prev,
      scannerUserIds: prev.scannerUserIds.includes(scannerId)
        ? prev.scannerUserIds.filter((id) => id !== scannerId)
        : [...prev.scannerUserIds, scannerId],
    }));
  }

  function toggleModalScanner(scannerId: string) {
    setSelectedModalScannerIds((prev) =>
      prev.includes(scannerId) ? prev.filter((id) => id !== scannerId) : [...prev, scannerId]
    );
  }

  function handleMapLocationChange(lat: number, lng: number) {
    setForm((prev) => ({
      ...prev,
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
    }));
  }

  async function handlePosterFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await eventsApi.uploadPoster(file);
      setForm((prev) => ({ ...prev, posterUrl: url }));
      toast.success('Đã tải ảnh bìa sự kiện lên máy chủ.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Tải ảnh bìa thất bại.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: UpsertEventPayload = {
        title: form.title,
        description: form.description,
        posterUrl: form.posterUrl || null,
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
        registrationDeadline: new Date(form.registrationDeadline).toISOString(),
        locationName: form.locationName,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        checkInRadiusMeters: Number(form.checkInRadiusMeters) || 150,
        maxCapacity: Number(form.maxCapacity),
        vipCapacity: Math.max(0, Number(form.vipCapacity) || 0),
        drlPoints: Number(form.drlPoints),
        requireCheckOut: form.requireCheckOut,
        facultyId: form.facultyId || null,
        managerUserId: isAdmin ? form.managerUserId || null : null,
        scannerUserIds: form.scannerUserIds,
        drlCategoryId: form.drlCategoryId,
        saveAsDraft: editingId ? undefined : saveAsDraftRef.current,
        semesterId: form.semesterId || null,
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
      setModalOpen(false);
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

  async function handleCancelEventSubmit(e: FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;

    const trimmedReason = cancelReason.trim();
    if (trimmedReason.length < 10) {
      toast.error('Lý do hủy sự kiện phải có ít nhất 10 ký tự.');
      return;
    }

    setCancelling(true);
    try {
      await eventsApi.cancelEvent(cancelTarget.id, trimmedReason);
      toast.success(`Đã hủy sự kiện "${cancelTarget.title}" và thông báo đến sinh viên.`);
      setCancelTarget(null);
      setCancelReason('');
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#181512] dark:text-white">
            {isAdmin ? 'Quản lý & Phân công Sự kiện' : 'Sự kiện phụ trách'}
          </h1>
          <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
            {isAdmin
              ? 'Tạo sự kiện cấp Trường/Khoa, phân công Chủ nhiệm Sự kiện, bố trí Người Soát Vé và xuất báo cáo ĐRL.'
              : 'Quản lý các sự kiện được phân công, phân công Người Soát Vé, chiếu QR động 30s và xuất Excel ĐRL.'}
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <CalendarPlus className="h-4 w-4" />
          {isAdmin ? 'Tạo & Phân công sự kiện' : 'Đề xuất sự kiện mới'}
        </Button>
      </div>

      {/* Search & Status Filters */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8078] dark:text-[#8E847C]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo tên sự kiện, Khoa hoặc Chủ nhiệm..."
              className="w-full rounded-xl border border-[#E2DAD1] bg-white py-2 pl-9 pr-3 text-sm text-[#181512] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
            />
          </div>
          {(searchInput || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setStatusFilter('ALL');
              }}
              className="self-start text-xs font-medium text-brand-600 hover:underline dark:text-brand-400 sm:self-auto"
            >
              Xóa bộ lọc ({filteredEvents.length}/{events.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {statusFilterOrder.map((st) => {
            const count = countByStatus[st] ?? 0;
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-[#F3EFEA] text-[#5C534D] hover:bg-[#E7E0D8] dark:bg-[#211E1B] dark:text-[#C7BEB6] dark:hover:bg-[#2A2622]'
                )}
              >
                {statusLabels[st]} ({count})
              </button>
            );
          })}
        </div>
      </Card>

      {loading ? (
        <SkeletonRow variant="card" count={4} />
      ) : filteredEvents.length === 0 ? (
        <Card className="text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
          {events.length === 0
            ? 'Chưa có sự kiện nào được phân công hoặc khởi tạo.'
            : 'Không tìm thấy sự kiện nào khớp với bộ lọc hiện tại.'}
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredEvents.map((ev) => {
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
            const hasOverflowMenu =
              !isCancelled &&
              ((isApproved && (canEdit || canManageRegs)) ||
                ((isDraftOrRejected || isPending) && canManagePermissions) ||
                isApproved ||
                isCompleted ||
                ((isDraftOrRejected || isPending || isApproved) && canEdit));
            const isMenuOpen = openMenuId === ev.id;
            const needsScanners = isApproved && ev.assignedScannerCount === 0;

            return (
              <Card
                key={ev.id}
                className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone[ev.status]}>{getEventStatusLabel(ev.status)}</Badge>
                    <Badge tone="brand">+{ev.drlPoints} ĐRL</Badge>
                    {(ev.vipCapacity ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
                        <Crown className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        VIP: {ev.vipOccupiedCount ?? 0}/{ev.vipCapacity} ghế
                      </span>
                    )}
                    {ev.semesterCode && <Badge tone="neutral">{ev.semesterCode}</Badge>}
                    {ev.requireCheckOut && <Badge tone="warning">Điểm danh 2 lượt</Badge>}
                    <span className="text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                      {ev.facultyName}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-[#181512] dark:text-white">{ev.title}</h2>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C534D] dark:text-[#9C9289]">
                    <span>
                      {formatDateTime(ev.startTime)} · {ev.locationName} · {ev.registeredCount}/
                      {ev.maxCapacity} chỗ
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#181512] dark:text-[#E4DDD7]">
                      <UserCheck className="h-3.5 w-3.5 text-[#F36F21]" aria-hidden="true" />
                      Chủ nhiệm: {ev.managerName}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 font-medium',
                        needsScanners
                          ? 'font-semibold text-[#D8530A] dark:text-[#FF944D]'
                          : 'text-emerald-700 dark:text-emerald-400'
                      )}
                    >
                      <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                      {needsScanners
                        ? 'Chưa gán Người Soát Vé'
                        : `${ev.assignedScannerCount} Người Soát Vé`}
                    </span>
                  </div>
                  {ev.status === 'Rejected' && ev.rejectionReason && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      Lý do từ chối: {ev.rejectionReason}
                    </p>
                  )}
                </div>

                {/* Action Hierarchy: 1 Primary CTA + max 1-2 Secondary + Overflow Menu */}
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {/* Draft / Rejected */}
                  {isDraftOrRejected && canEdit && (
                    <>
                      <Button
                        size="sm"
                        disabled={submittingId === ev.id}
                        onClick={() => void handleSubmitForApproval(ev)}
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        {submittingId === ev.id ? 'Đang gửi...' : 'Gửi duyệt'}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => void openEditModal(ev.id)}>
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Chỉnh sửa
                      </Button>
                    </>
                  )}

                  {/* Pending */}
                  {isPending && (
                    <>
                      {canEdit && (
                        <Button variant="outline" size="sm" onClick={() => void openEditModal(ev.id)}>
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          Chỉnh sửa đề xuất
                        </Button>
                      )}
                      {canOpenManageHub && (
                        <Link to={`${routePrefix}/events/${ev.id}/registrations`}>
                          <Button variant="outline" size="sm">
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            Danh sách & Khảo sát
                          </Button>
                        </Link>
                      )}
                    </>
                  )}

                  {/* Approved */}
                  {isApproved && (
                    <>
                      {canProjectQr && (
                        <Link to={`${routePrefix}/events/${ev.id}/live-qr`}>
                          <Button size="sm">
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            Chiếu QR Hội trường
                          </Button>
                        </Link>
                      )}
                      {canOpenManageHub && (
                        <Link to={`${routePrefix}/events/${ev.id}/registrations`}>
                          <Button variant="outline" size="sm">
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            Danh sách & Điểm danh ({ev.registeredCount})
                          </Button>
                        </Link>
                      )}
                      {canManagePermissions && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void openScannerAssignModal(ev)}
                          className={cn(
                            needsScanners &&
                              'border-[#F36F21]/50 bg-[#FFF5EE] text-[#B84308] hover:bg-[#FDEEE3] dark:border-[#F36F21]/50 dark:bg-[#F36F21]/15 dark:text-[#FF944D] dark:hover:bg-[#F36F21]/25'
                          )}
                        >
                          <ScanLine className="h-3.5 w-3.5 text-[#F36F21]" aria-hidden="true" />
                          Phân công Soát vé ({ev.assignedScannerCount})
                        </Button>
                      )}
                    </>
                  )}

                  {/* Completed */}
                  {isCompleted && (
                    <>
                      {canManageRegs && (
                        <Button size="sm" onClick={() => void handleExportExcel(ev.id, ev.title)}>
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Xuất Excel ĐRL
                        </Button>
                      )}
                      {canOpenManageHub && (
                        <Link to={`${routePrefix}/events/${ev.id}/registrations`}>
                          <Button variant="outline" size="sm">
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            Kết quả & Khảo sát
                          </Button>
                        </Link>
                      )}
                    </>
                  )}

                  {/* Cancelled */}
                  {isCancelled && canOpenManageHub && (
                    <Link to={`${routePrefix}/events/${ev.id}/registrations`}>
                      <Button variant="outline" size="sm">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        Xem lịch sử đăng ký
                      </Button>
                    </Link>
                  )}

                  {/* Overflow Menu ("⋯ Thao tác") */}
                  {hasOverflowMenu && (
                    <div data-event-action-menu className="relative">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        aria-label={`Thêm thao tác cho ${ev.title}`}
                        onClick={() => setOpenMenuId((prev) => (prev === ev.id ? null : ev.id))}
                        className="px-2.5"
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        <span className="hidden sm:inline">Thao tác</span>
                      </Button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 top-10 z-30 w-56 rounded-2xl border border-[#EFEAE4] bg-white p-1.5 shadow-xl dark:border-[#2B2623] dark:bg-[#1B1917]"
                        >
                          {isApproved && (
                            <>
                              {canEdit && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    void openEditModal(ev.id);
                                  }}
                                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#3F3832] transition-colors hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C] dark:hover:text-[#FAF6F3]"
                                >
                                  <Edit3 className="h-3.5 w-3.5 text-[#7A7068]" aria-hidden="true" />
                                  Chỉnh sửa sự kiện
                                </button>
                              )}
                              {canManageRegs && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    void handleExportExcel(ev.id, ev.title);
                                  }}
                                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#3F3832] transition-colors hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C] dark:hover:text-[#FAF6F3]"
                                >
                                  <Download className="h-3.5 w-3.5 text-[#7A7068]" aria-hidden="true" />
                                  Xuất Excel ĐRL
                                </button>
                              )}
                            </>
                          )}

                          {(isDraftOrRejected || isPending) && canManagePermissions && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                void openScannerAssignModal(ev);
                              }}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#3F3832] transition-colors hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C] dark:hover:text-[#FAF6F3]"
                            >
                              <ScanLine className="h-3.5 w-3.5 text-[#F36F21]" aria-hidden="true" />
                              Phân công Người soát vé
                            </button>
                          )}

                          {(isApproved || isCompleted) && (
                            <Link
                              to={`/events/${ev.id}`}
                              role="menuitem"
                              onClick={() => setOpenMenuId(null)}
                              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#3F3832] transition-colors hover:bg-[#FAF7F4] hover:text-[#181512] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C] dark:hover:text-[#FAF6F3]"
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-[#7A7068]" aria-hidden="true" />
                              Xem trên Cổng SV
                            </Link>
                          )}

                          {(isDraftOrRejected || isPending || isApproved) && canEdit && (
                            <>
                              <div className="my-1 border-t border-[#EFEAE4] dark:border-[#2B2623]" />
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setCancelTarget(ev);
                                  setCancelReason('');
                                }}
                                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                              >
                                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                {isPending ? 'Hủy đề xuất' : 'Hủy sự kiện'}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Quick Assign TicketScanners Modal */}
      {scannerModalEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!savingScanners) setScannerModalEvent(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Phân công Người Soát Vé"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveScannerAssignments}
            className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <div>
                <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
                  Phân công Người Soát Vé
                </h2>
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                  {scannerModalEvent.title}
                </p>
              </div>
              <button
                type="button"
                disabled={savingScanners}
                onClick={() => setScannerModalEvent(null)}
                className="rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#221F1C]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingScannerModal ? (
              <SkeletonRow variant="card" count={2} />
            ) : assignableScanners.length === 0 ? (
              <p className="rounded-xl bg-[#F7F4F0] p-4 text-center text-xs text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
                Chưa có tài khoản Người Soát Vé đang hoạt động trong hệ thống.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {assignableScanners.map((sc) => {
                  const checked = selectedModalScannerIds.includes(sc.id);
                  return (
                    <label
                      key={sc.id}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 transition-colors',
                        checked
                          ? 'border-[#F36F21] bg-[#FFF5EE] dark:border-[#F36F21]/60 dark:bg-[#F36F21]/14'
                          : 'border-[#EFEAE4] bg-[#FAF7F4] hover:border-[#E2D6CA] dark:border-[#2B2623] dark:bg-[#211E1B]'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModalScanner(sc.id)}
                          className="h-4 w-4 rounded border-[#E2DAD1] text-[#F36F21] focus:ring-[#F36F21]"
                        />
                        <div>
                          <p className="text-sm font-semibold text-[#181512] dark:text-[#FAF6F3]">
                            {sc.fullName}{' '}
                            {sc.studentCode && (
                              <span className="font-mono text-xs text-[#7A7068] dark:text-[#9C9289]">
                                ({sc.studentCode})
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">{sc.email}</p>
                        </div>
                      </div>
                      {checked && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F36F21] px-2 py-0.5 text-[10px] font-bold text-white">
                          <Check className="h-3 w-3" /> Được giao
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
              <Button
                type="button"
                variant="outline"
                disabled={savingScanners}
                onClick={() => setScannerModalEvent(null)}
              >
                Đóng
              </Button>
              <Button type="submit" disabled={savingScanners || loadingScannerModal}>
                {savingScanners
                  ? 'Đang lưu...'
                  : `Lưu phân công (${selectedModalScannerIds.length})`}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Event Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!saving) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <h2 className="text-lg font-bold text-[#181512] dark:text-white">
                {editingId ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#221F1C]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                  Tên sự kiện *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                  Mô tả chi tiết *
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Khoa / Đơn vị chủ trì *
                  </label>
                  <select
                    required
                    value={form.facultyId}
                    onChange={(e) => setForm({ ...form, facultyId: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                  >
                    {faculties.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.code} — {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                {isAdmin && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                      Phân công Chủ nhiệm Sự kiện *
                    </label>
                    <select
                      required
                      value={form.managerUserId}
                      onChange={(e) => setForm({ ...form, managerUserId: e.target.value })}
                      className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                    >
                      <option value="">-- Chọn Chủ nhiệm Sự kiện --</option>
                      {assignableManagers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} ({m.facultyName || m.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Tiêu chí ĐRL *
                  </label>
                  <select
                    required
                    value={form.drlCategoryId}
                    onChange={(e) => setForm({ ...form, drlCategoryId: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name} (Tối đa {c.maxPoints}đ)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Học kỳ ĐRL
                  </label>
                  <select
                    value={form.semesterId}
                    onChange={(e) => setForm({ ...form, semesterId: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                  >
                    <option value="">Tự động theo ngày bắt đầu</option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id} disabled={s.isLocked && s.id !== form.semesterId}>
                        {s.code} — {s.name}
                        {s.isCurrent ? ' (Hiện tại)' : ''}
                        {s.isLocked ? ' [Đã chốt sổ]' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Multi-select TicketScanners */}
              {assignableScanners.length > 0 && (
                <div className="space-y-2 rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3.5 dark:border-[#2B2623] dark:bg-[#211E1B]/70">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                    <ScanLine className="h-3.5 w-3.5 text-[#F36F21]" />
                    Bố trí Người Soát Vé tại cổng hội trường ({form.scannerUserIds.length} đã chọn)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {assignableScanners.map((sc) => {
                      const active = form.scannerUserIds.includes(sc.id);
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => toggleFormScanner(sc.id)}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                            active
                              ? 'border-[#F36F21] bg-[#FDEEE3] text-[#E05A10] dark:border-[#F36F21]/60 dark:bg-[#F36F21]/20 dark:text-[#FF944D]'
                              : 'border-[#E2DAD1] bg-white text-[#5C534D] hover:bg-[#FAF7F4] dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#C7BEB6]'
                          )}
                        >
                          {active && <Check className="h-3.5 w-3.5" />}
                          <span>{sc.fullName}</span>
                          {sc.studentCode && <span className="opacity-70">({sc.studentCode})</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Bắt đầu *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-2.5 py-2 text-xs text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Kết thúc *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-2.5 py-2 text-xs text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Hạn đăng ký *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={form.registrationDeadline}
                    onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-2.5 py-2 text-xs text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Địa điểm / Hội trường *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.locationName}
                    onChange={(e) => setForm({ ...form, locationName: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Bán kính GPS (m)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={5000}
                    required
                    value={form.checkInRadiusMeters}
                    onChange={(e) => setForm({ ...form, checkInRadiusMeters: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3.5 dark:border-[#38322D] dark:bg-[#211E1B]/70">
                <EventLocationMap
                  latitude={form.latitude ? Number(form.latitude) : null}
                  longitude={form.longitude ? Number(form.longitude) : null}
                  radiusMeters={Number(form.checkInRadiusMeters) || 150}
                  locationName={form.locationName || 'Địa điểm sự kiện'}
                  editable
                  showLocateButton
                  onLocationChange={handleMapLocationChange}
                  heightClass="h-60"
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                      Vĩ độ (GPS)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.latitude}
                      onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                      className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#FAF6F3]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                      Kinh độ (GPS)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.longitude}
                      onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                      className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#FAF6F3]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                      Sức chứa Sinh viên *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={form.maxCapacity}
                      onChange={(e) => setForm({ ...form, maxCapacity: e.target.value })}
                      className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#FAF6F3]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="event-vip-capacity-input"
                      className="mb-1 flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300"
                    >
                      <Crown className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      Quỹ ghế Khách VIP / Đại biểu
                    </label>
                    <input
                      id="event-vip-capacity-input"
                      type="number"
                      min={0}
                      max={500}
                      value={form.vipCapacity}
                      onChange={(e) => setForm({ ...form, vipCapacity: e.target.value })}
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-[#181512] focus:border-amber-500 focus:outline-none dark:border-amber-600/50 dark:bg-[#1B1917] dark:text-[#FAF6F3]"
                    />
                    <p className="mt-1 text-[11px] leading-snug text-[#7A7068] dark:text-[#9C9289]">
                      Tách riêng khỏi quỹ ghế sinh viên phổ thông (nhập 0 nếu không có khu VIP)
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                      Điểm ĐRL *
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={form.drlPoints}
                      onChange={(e) => setForm({ ...form, drlPoints: e.target.value })}
                      className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#1B1917] dark:text-[#FAF6F3]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#C7BEB6]">
                    Ảnh bìa sự kiện (Đường dẫn hoặc Tải ảnh)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.posterUrl}
                      onChange={(e) => setForm({ ...form, posterUrl: e.target.value })}
                      placeholder="/assets/dnu/real/hoi-thao-cntt-ai.jpg"
                      className="flex-1 rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-xs text-[#181512] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#FAF6F3]"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E2DAD1] bg-[#FAF7F4] px-3 py-2 text-xs font-semibold text-[#3F3832] hover:bg-[#F3EFEA] dark:border-[#38322D] dark:bg-[#211E1B] dark:text-[#D5CCC4]">
                      <Upload className="h-3.5 w-3.5" />
                      {uploading ? 'Đang tải...' : 'Tải ảnh'}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        className="hidden"
                        onChange={handlePosterFileChange}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                    <input
                      type="checkbox"
                      checked={form.requireCheckOut}
                      onChange={(e) => setForm({ ...form, requireCheckOut: e.target.checked })}
                      className="h-4 w-4 rounded border-[#E2DAD1] text-[#F36F21]"
                    />
                    Yêu cầu điểm danh ra cuối sự kiện (2 lượt)
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-[#EFEAE4] pt-4 dark:border-[#2B2623]">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                >
                  Đóng
                </Button>
                {!editingId && (
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => {
                      saveAsDraftRef.current = true;
                    }}
                  >
                    <FileText className="h-4 w-4" />
                    Lưu bản nháp
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={saving}
                  onClick={() => {
                    saveAsDraftRef.current = false;
                  }}
                >
                  {saving
                    ? 'Đang lưu...'
                    : editingId
                      ? 'Lưu thay đổi'
                      : isAdmin
                        ? 'Tạo & Công bố ngay'
                        : 'Gửi đề xuất phê duyệt'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Event Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!cancelling) setCancelTarget(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Hủy sự kiện"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCancelEventSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <h2 className="text-lg font-bold text-[#181512] dark:text-white">
              Xác nhận hủy sự kiện
            </h2>
            <p className="text-xs text-[#5C534D] dark:text-[#C7BEB6]">
              Hủy sự kiện <strong>{cancelTarget.title}</strong> sẽ hủy toàn bộ vé đã đăng ký mà không
              trừ điểm uy tín của sinh viên, đồng thời gửi thông báo ngay.
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Lý do hủy sự kiện (tối thiểu 10 ký tự) *
              </label>
              <textarea
                rows={3}
                required
                minLength={10}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="VD: Thay đổi lịch thi học kỳ toàn trường, dời chương trình sang tháng sau..."
                className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
              >
                Đóng
              </Button>
              <Button type="submit" variant="danger" disabled={cancelling}>
                {cancelling ? 'Đang hủy...' : 'Xác nhận hủy sự kiện'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
