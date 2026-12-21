import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { eventsApi } from '@/features/events/api';
import { AssignableStaffItem } from '@/features/events/types';
import { eventPermissionsApi } from '@/features/event-permissions/api';
import {
  EVENT_PERMISSION_META,
  EventPermissionFlag,
  EventPermissionsOverview,
  EventStaffPermissionItem,
  PERMISSION_PRESETS,
  PermissionUserLookupItem,
} from '@/features/event-permissions/types';
import { getRoleDisplayLabel, useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';
import { useDebounce } from '@/utils/useDebounce';

interface EventPermissionsTabProps {
  eventId: string;
  onPermissionsChanged?: (overview: EventPermissionsOverview) => void;
}

export function EventPermissionsTab({
  eventId,
  onPermissionsChanged,
}: EventPermissionsTabProps) {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'Admin';

  const [overview, setOverview] = useState<EventPermissionsOverview | null>(null);
  const [loading, setLoading] = useState(true);

  // Block 1: Manager Permissions State (Admin editable)
  const [assignableManagers, setAssignableManagers] = useState<AssignableStaffItem[]>([]);
  const [selectedManagerId, setSelectedManagerId] = useState('');
  const [managerPerms, setManagerPerms] = useState<EventPermissionFlag[]>([]);
  const [savingManager, setSavingManager] = useState(false);

  // Block 2: Add / Edit Staff Assignment State
  const [lookupQuery, setLookupQuery] = useState('');
  const debouncedLookup = useDebounce(lookupQuery, 300);
  const [lookupResults, setLookupResults] = useState<PermissionUserLookupItem[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const [selectedStaffUser, setSelectedStaffUser] = useState<PermissionUserLookupItem | null>(null);
  const [editingStaff, setEditingStaff] = useState<EventStaffPermissionItem | null>(null);
  const [staffRoleLabel, setStaffRoleLabel] = useState('Người Soát Vé Cổng');
  const [staffPerms, setStaffPerms] = useState<EventPermissionFlag[]>(['OperateScanner']);
  const [savingStaff, setSavingStaff] = useState(false);

  // Revoke confirmation
  const [revokeTarget, setRevokeTarget] = useState<EventStaffPermissionItem | null>(null);
  const [revoking, setRevoking] = useState(false);

  const onPermissionsChangedRef = useRef(onPermissionsChanged);
  useEffect(() => {
    onPermissionsChangedRef.current = onPermissionsChanged;
  }, [onPermissionsChanged]);

  const loadPermissions = useCallback(async () => {
    setLoading(true);
    try {
      const [res, managers] = await Promise.all([
        eventPermissionsApi.getEventPermissions(eventId),
        isAdmin ? eventsApi.listAssignableManagers().catch(() => []) : Promise.resolve([]),
      ]);
      setOverview(res);
      setAssignableManagers(managers);
      setSelectedManagerId(res.manager.userId);
      setManagerPerms(res.manager.permissions);
      onPermissionsChangedRef.current?.(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được cấu hình phân quyền sự kiện.');
    } finally {
      setLoading(false);
    }
  }, [eventId, isAdmin]);

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  // Maximum permission ceiling the current actor is legally allowed to delegate (Anti-Privilege Escalation)
  const allowedCeiling = useMemo<Set<EventPermissionFlag>>(() => {
    if (!overview) return new Set();
    if (isAdmin) {
      return new Set(EVENT_PERMISSION_META.map((m) => m.key));
    }
    const managerSet = new Set(overview.manager.permissions);
    return new Set(overview.myEffectivePermissions.filter((p) => managerSet.has(p)));
  }, [overview, isAdmin]);

  // Search users for staff permission assignment
  useEffect(() => {
    if (!overview?.canManageStaffPermissions) return;
    setSearchingUsers(true);
    eventPermissionsApi
      .lookupUsers(eventId, debouncedLookup)
      .then(setLookupResults)
      .catch(() => setLookupResults([]))
      .finally(() => setSearchingUsers(false));
  }, [eventId, debouncedLookup, overview?.canManageStaffPermissions]);

  function toggleManagerFlag(flag: EventPermissionFlag) {
    if (!overview?.canEditManagerPermissions) return;
    setManagerPerms((prev) =>
      prev.includes(flag) ? prev.filter((p) => p !== flag) : [...prev, flag]
    );
  }

  async function handleSaveManagerPermissions() {
    if (!overview?.canEditManagerPermissions) return;
    setSavingManager(true);
    try {
      const updated = await eventPermissionsApi.updateManagerPermissions(eventId, {
        managerUserId: selectedManagerId || overview.manager.userId,
        permissions: managerPerms,
      });
      setOverview(updated);
      setSelectedManagerId(updated.manager.userId);
      setManagerPerms(updated.manager.permissions);
      onPermissionsChanged?.(updated);
      toast.success('Đã cập nhật phạm vi quyền Chủ nhiệm cho sự kiện này.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cập nhật quyền Chủ nhiệm thất bại.');
    } finally {
      setSavingManager(false);
    }
  }

  function applyPreset(preset: (typeof PERMISSION_PRESETS)[number]) {
    const allowedPerms = preset.permissions.filter((p) => allowedCeiling.has(p));
    setStaffRoleLabel(preset.roleLabel);
    setStaffPerms(allowedPerms);
    if (allowedPerms.length < preset.permissions.length) {
      toast.warning(
        'Một số quyền trong gói mẫu đã được tự động ẩn vì vượt quá phạm vi quyền bạn được cấp ở sự kiện này.'
      );
    }
  }

  function toggleStaffFlag(flag: EventPermissionFlag) {
    if (!allowedCeiling.has(flag)) return;
    setStaffPerms((prev) =>
      prev.includes(flag) ? prev.filter((p) => p !== flag) : [...prev, flag]
    );
  }

  function startEditStaff(item: EventStaffPermissionItem) {
    setEditingStaff(item);
    setSelectedStaffUser({
      id: item.userId,
      fullName: item.fullName,
      email: item.email,
      studentCode: item.studentCode,
      role: item.baseRole,
      facultyName: item.facultyName,
    });
    setStaffRoleLabel(item.roleLabel);
    setStaffPerms(item.permissions.filter((p) => allowedCeiling.has(p)));
  }

  function resetStaffEditor() {
    setEditingStaff(null);
    setSelectedStaffUser(null);
    setStaffRoleLabel('Người Soát Vé Cổng');
    setStaffPerms(allowedCeiling.has('OperateScanner') ? ['OperateScanner'] : []);
  }

  async function handleSaveStaffPermission(e: FormEvent) {
    e.preventDefault();
    if (!selectedStaffUser) {
      toast.error('Vui lòng chọn nhân sự cần cấp quyền.');
      return;
    }
    if (staffPerms.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 quyền trên sự kiện này.');
      return;
    }

    setSavingStaff(true);
    try {
      if (editingStaff) {
        await eventPermissionsApi.updateStaffPermission(eventId, selectedStaffUser.id, {
          userId: selectedStaffUser.id,
          roleLabel: staffRoleLabel.trim() || 'Nhân sự hỗ trợ',
          permissions: staffPerms,
        });
        toast.success(`Đã cập nhật quyền sự kiện cho ${selectedStaffUser.fullName}.`);
      } else {
        await eventPermissionsApi.upsertStaffPermission(eventId, {
          userId: selectedStaffUser.id,
          roleLabel: staffRoleLabel.trim() || 'Nhân sự hỗ trợ',
          permissions: staffPerms,
        });
        toast.success(`Đã cấp quyền trên sự kiện này cho ${selectedStaffUser.fullName}.`);
      }
      resetStaffEditor();
      await loadPermissions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu phân quyền nhân sự.');
    } finally {
      setSavingStaff(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await eventPermissionsApi.removeStaffPermission(eventId, revokeTarget.userId);
      toast.success(`Đã thu hồi quyền của ${revokeTarget.fullName} trên sự kiện này.`);
      setRevokeTarget(null);
      await loadPermissions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thu hồi quyền.');
    } finally {
      setRevoking(false);
    }
  }

  if (loading) {
    return <SkeletonRow variant="card" count={2} />;
  }

  if (!overview) {
    return (
      <Card className="text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
        Không có dữ liệu phân quyền cho sự kiện này.
      </Card>
    );
  }

  const managerDirty =
    selectedManagerId !== overview.manager.userId ||
    managerPerms.length !== overview.manager.permissions.length ||
    managerPerms.some((p) => !overview.manager.permissions.includes(p));

  return (
    <div className="space-y-5">
      {/* BLOCK 1: EVENT MANAGER SCOPED PERMISSIONS */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEAE4] pb-3.5 dark:border-[#2B2623]">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">
              <UserCheck className="h-5 w-5 text-[#F36F21]" aria-hidden="true" />
              Quyền Chủ nhiệm trên Sự kiện này
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7068] dark:text-[#9C9289]">
              {overview.canEditManagerPermissions
                ? 'Quản trị viên Phòng CTSV có thể đổi Chủ nhiệm phụ trách và bật/tắt chi tiết từng quyền cho riêng sự kiện này.'
                : 'Phạm vi quyền điều hành mà Phòng CTSV cấp cho Chủ nhiệm trên sự kiện này (cô lập, không ảnh hưởng sự kiện khác).'}
            </p>
          </div>
          {overview.canEditManagerPermissions && (
            <Button
              type="button"
              size="sm"
              disabled={savingManager || !managerDirty}
              onClick={() => void handleSaveManagerPermissions()}
            >
              {savingManager ? 'Đang lưu...' : 'Lưu quyền Chủ nhiệm'}
            </Button>
          )}
        </div>

        {/* Manager Selector / Read-Only Info */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FAF7F4] p-3.5 dark:bg-[#211E1B]">
          <div>
            <p className="text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
              Chủ nhiệm phụ trách hiện tại
            </p>
            <p className="text-sm font-bold text-[#181512] dark:text-[#FAF6F3]">
              {overview.manager.fullName}{' '}
              {overview.manager.staffCode && (
                <span className="font-mono text-xs font-medium text-[#7A7068] dark:text-[#9C9289]">
                  ({overview.manager.staffCode})
                </span>
              )}
            </p>
            <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
              {overview.manager.email}
              {overview.manager.facultyName ? ` · ${overview.manager.facultyName}` : ''}
            </p>
          </div>

          {overview.canEditManagerPermissions && assignableManagers.length > 0 && (
            <div className="w-full sm:w-72">
              <label
                htmlFor="event-perm-manager-select"
                className="mb-1 block text-[11px] font-semibold text-[#5C534D] dark:text-[#C7BEB6]"
              >
                Đổi Chủ nhiệm cho sự kiện này
              </label>
              <select
                id="event-perm-manager-select"
                value={selectedManagerId}
                onChange={(e) => setSelectedManagerId(e.target.value)}
                className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-xs font-semibold text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
              >
                {assignableManagers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.facultyName || m.email})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 6 Granular Permission Switches */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {EVENT_PERMISSION_META.map((perm) => {
            const enabled = managerPerms.includes(perm.key);
            const editable = overview.canEditManagerPermissions;
            return (
              <button
                key={perm.key}
                type="button"
                role="switch"
                aria-checked={enabled}
                disabled={!editable}
                onClick={() => toggleManagerFlag(perm.key)}
                className={cn(
                  'flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors',
                  editable ? 'cursor-pointer' : 'cursor-default',
                  enabled
                    ? 'border-[#F36F21]/50 bg-[#FFF5EE] dark:border-[#F36F21]/45 dark:bg-[#F36F21]/14'
                    : 'border-[#EFEAE4] bg-white opacity-80 dark:border-[#2B2623] dark:bg-[#161412]'
                )}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#181512] dark:text-[#FAF6F3]">
                    {perm.label}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#7A7068] dark:text-[#9C9289]">
                    {perm.description}
                  </p>
                </div>
                <span
                  className={cn(
                    'mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
                    enabled ? 'justify-end bg-[#F36F21]' : 'justify-start bg-[#D5CCC4] dark:bg-[#38322D]'
                  )}
                >
                  <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* BLOCK 2: PER-EVENT DELEGATED STAFF PERMISSIONS */}
      <Card className="space-y-4">
        <div className="border-b border-[#EFEAE4] pb-3.5 dark:border-[#2B2623]">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Nhân sự được phân quyền riêng cho Sự kiện này ({overview.staffAssignments.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7068] dark:text-[#9C9289]">
            Mọi quyền cấp ở đây chỉ có hiệu lực cô lập trên sự kiện <strong>{overview.eventTitle}</strong>, hoàn toàn không cấp quyền sang các sự kiện khác.
          </p>
        </div>

        {overview.canManageStaffPermissions ? (
          <form
            onSubmit={handleSaveStaffPermission}
            className="space-y-4 rounded-2xl border border-[#EFEAE4] bg-[#FAF7F4] p-4 dark:border-[#2B2623] dark:bg-[#211E1B]/70"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#181512] dark:text-[#FAF6F3]">
                <UserPlus className="h-4 w-4 text-[#F36F21]" aria-hidden="true" />
                {editingStaff
                  ? `Đang chỉnh quyền của: ${editingStaff.fullName}`
                  : 'Cấp quyền nhanh cho nhân sự hỗ trợ trong sự kiện này'}
              </p>
              {editingStaff && (
                <button
                  type="button"
                  onClick={resetStaffEditor}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#7A7068] hover:text-[#181512] dark:text-[#9C9289]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Hủy sửa
                </button>
              )}
            </div>

            {/* Step 1: Search & Pick User */}
            {!editingStaff && (
              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8078]"
                    aria-hidden="true"
                  />
                  <input
                    id="event-perm-user-search"
                    type="text"
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    placeholder="Tìm tài khoản theo Tên, MSSV hoặc Email DNU..."
                    className="w-full rounded-xl border border-[#E2DAD1] bg-white py-2 pl-9 pr-3 text-sm text-[#181512] focus:border-[#F36F21] focus:outline-none dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
                  />
                </div>

                {selectedStaffUser ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F36F21]/50 bg-[#FFF5EE] px-3 py-2 text-xs dark:border-[#F36F21]/40 dark:bg-[#F36F21]/15">
                    <div>
                      <p className="font-bold text-[#181512] dark:text-[#FAF6F3]">
                        {selectedStaffUser.fullName}{' '}
                        {selectedStaffUser.studentCode && (
                          <span className="font-mono text-[#7A7068] dark:text-[#9C9289]">
                            ({selectedStaffUser.studentCode})
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#7A7068] dark:text-[#C7BEB6]">
                        {selectedStaffUser.email} · Vai trò gốc: {getRoleDisplayLabel(selectedStaffUser.role)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedStaffUser(null)}
                      className="cursor-pointer rounded-lg p-1 text-[#7A7068] hover:bg-white/70 dark:hover:bg-black/20"
                      aria-label="Đổi người khác"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-[#EFEAE4] bg-white p-1.5 dark:border-[#2B2623] dark:bg-[#161412]">
                    {searchingUsers ? (
                      <p className="py-3 text-center text-xs text-[#8A8078]">Đang tìm tài khoản...</p>
                    ) : lookupResults.length === 0 ? (
                      <p className="py-3 text-center text-xs text-[#8A8078]">
                        Không tìm thấy tài khoản phù hợp.
                      </p>
                    ) : (
                      lookupResults.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setSelectedStaffUser(u)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-[#FAF7F4] dark:hover:bg-[#221F1C]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#181512] dark:text-[#FAF6F3]">
                              {u.fullName}{' '}
                              {u.studentCode && (
                                <span className="font-mono font-normal text-[#7A7068]">
                                  ({u.studentCode})
                                </span>
                              )}
                            </p>
                            <p className="truncate text-[11px] text-[#7A7068] dark:text-[#9C9289]">
                              {u.email}
                            </p>
                          </div>
                          <Badge tone="neutral">{getRoleDisplayLabel(u.role)}</Badge>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step 2: 1-Click Presets + Role Label */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-7">
                <p className="mb-1.5 text-[11px] font-semibold text-[#5C534D] dark:text-[#C7BEB6]">
                  Chọn nhanh gói quyền mẫu (1 chạm)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PERMISSION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="cursor-pointer rounded-full border border-[#E2DAD1] bg-white px-3 py-1.5 text-xs font-semibold text-[#3F3832] transition-colors hover:border-[#F36F21] hover:bg-[#FFF5EE] hover:text-[#D8530A] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#D5CCC4] dark:hover:border-[#F36F21] dark:hover:text-[#FF944D]"
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="md:col-span-5">
                <label
                  htmlFor="event-perm-role-label"
                  className="mb-1 block text-[11px] font-semibold text-[#5C534D] dark:text-[#C7BEB6]"
                >
                  Nhãn nhiệm vụ tại sự kiện *
                </label>
                <input
                  id="event-perm-role-label"
                  type="text"
                  required
                  maxLength={80}
                  value={staffRoleLabel}
                  onChange={(e) => setStaffRoleLabel(e.target.value)}
                  placeholder="VD: Lễ tân Đón VIP"
                  className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-1.5 text-xs font-semibold text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
                />
              </div>
            </div>

            {/* Step 3: Granular Flag Selector with Anti-Escalation Lock */}
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-[#5C534D] dark:text-[#C7BEB6]">
                Chọn chi tiết quyền trên sự kiện này
              </p>
              <div className="flex flex-wrap gap-2">
                {EVENT_PERMISSION_META.map((perm) => {
                  const locked = !allowedCeiling.has(perm.key);
                  const active = staffPerms.includes(perm.key);
                  return (
                    <button
                      key={perm.key}
                      type="button"
                      aria-pressed={active}
                      disabled={locked}
                      title={
                        locked
                          ? 'Bạn không có quyền này trên sự kiện nên không thể cấp cho nhân sự khác (chống leo thang đặc quyền).'
                          : perm.description
                      }
                      onClick={() => toggleStaffFlag(perm.key)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors',
                        locked
                          ? 'cursor-not-allowed border-[#EFEAE4] bg-[#F3EFEA] text-[#9C9289] opacity-65 dark:border-[#2B2623] dark:bg-[#161412] dark:text-[#6B615A]'
                          : active
                            ? 'cursor-pointer border-[#F36F21] bg-[#FDEEE3] text-[#D8530A] dark:border-[#F36F21]/60 dark:bg-[#F36F21]/20 dark:text-[#FF944D]'
                            : 'cursor-pointer border-[#E2DAD1] bg-white text-[#5C534D] hover:border-[#F36F21]/40 dark:border-[#38322D] dark:bg-[#161412] dark:text-[#C7BEB6]'
                      )}
                    >
                      {locked ? (
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : active ? (
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : null}
                      <span>{perm.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              {!isAdmin && allowedCeiling.size < EVENT_PERMISSION_META.length && (
                <p className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                  <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Các quyền có biểu tượng khóa nằm ngoài phạm vi Phòng CTSV cấp cho sự kiện này nên không thể ủy quyền lại.
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={savingStaff || !selectedStaffUser || staffPerms.length === 0}>
                {savingStaff
                  ? 'Đang lưu...'
                  : editingStaff
                    ? 'Lưu thay đổi quyền'
                    : 'Cấp quyền cho nhân sự'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-200">
            Phòng CTSV đang khóa quyền <strong>Phân quyền nhân sự</strong> của bạn trên sự kiện này. Bạn chỉ có thể xem danh sách hiện tại.
          </div>
        )}

        {/* Assigned Staff Table */}
        {overview.staffAssignments.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#7A7068] dark:text-[#9C9289]">
            Chưa có nhân sự hỗ trợ nào được phân quyền riêng trên sự kiện này.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#EFEAE4] dark:border-[#2B2623]">
            <table className="min-w-full divide-y divide-[#EFEAE4] text-left text-sm dark:divide-[#2B2623]">
              <thead className="bg-[#F7F4F0] text-xs uppercase text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
                <tr>
                  <th className="px-4 py-3">Nhân sự</th>
                  <th className="px-4 py-3">Vai trò sự kiện</th>
                  <th className="px-4 py-3">Quyền được cấp</th>
                  {overview.canManageStaffPermissions && (
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
                {overview.staffAssignments.map((st) => (
                  <tr key={st.userId} className="hover:bg-[#FAF7F4] dark:hover:bg-[#221F1C]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#181512] dark:text-[#FAF6F3]">
                        {st.fullName}{' '}
                        {st.studentCode && (
                          <span className="font-mono text-xs font-normal text-[#7A7068]">
                            ({st.studentCode})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                        {st.email} · {getRoleDisplayLabel(st.baseRole)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="brand">{st.roleLabel}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {st.permissions.map((flag) => {
                          const meta = EVENT_PERMISSION_META.find((m) => m.key === flag);
                          return (
                            <span
                              key={flag}
                              className="rounded-md bg-[#F3EFEA] px-2 py-0.5 text-[11px] font-semibold text-[#3F3832] dark:bg-[#272320] dark:text-[#D5CCC4]"
                            >
                              {meta?.shortLabel ?? flag}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    {overview.canManageStaffPermissions && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => startEditStaff(st)}
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Sửa
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-400"
                            onClick={() => setRevokeTarget(st)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Thu hồi
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Thu hồi quyền hỗ trợ sự kiện"
        description={
          revokeTarget ? (
            <>
              Bạn có chắc chắn muốn thu hồi toàn bộ quyền thao tác của <strong>{revokeTarget.fullName}</strong> trên sự kiện{' '}
              <strong>{overview.eventTitle}</strong>?
            </>
          ) : null
        }
        confirmLabel="Xác nhận thu hồi"
        confirmVariant="danger"
        loading={revoking}
        onConfirm={handleConfirmRevoke}
        onClose={() => setRevokeTarget(null)}
      />
    </div>
  );
}
