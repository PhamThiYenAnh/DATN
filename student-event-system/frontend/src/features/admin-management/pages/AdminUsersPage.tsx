import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  Lock,
  Search,
  ShieldAlert,
  Unlock,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { adminManagementApi } from '@/features/admin-management/api';
import {
  AdminFacultyItem,
  AdminUserItem,
  StudentImportResult,
} from '@/features/admin-management/types';
import { authApi } from '@/features/auth/api';
import { ReputationLogItem } from '@/features/auth/types';
import { getRoleDisplayLabel, UserRole } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';
import { useDebounce } from '@/utils/useDebounce';

function getRoleBadgeTone(role: UserRole): 'danger' | 'brand' | 'warning' | 'neutral' {
  switch (role) {
    case 'Admin':
      return 'danger';
    case 'EventManager':
      return 'brand';
    case 'TicketScanner':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [faculties, setFaculties] = useState<AdminFacultyItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [roleFilter, setRoleFilter] = useState<'' | UserRole>('');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive'>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Create/Edit Modal
  const [userModal, setUserModal] = useState<{ open: boolean; editing: AdminUserItem | null }>({
    open: false,
    editing: null,
  });
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    studentCode: '',
    email: '',
    password: '',
    fullName: '',
    phoneNumber: '',
    role: 'Student' as UserRole,
    facultyId: '',
    isActive: true,
  });

  // Status toggle confirmation
  const [statusTarget, setStatusTarget] = useState<AdminUserItem | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Excel Import Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<StudentImportResult | null>(null);

  // Reputation Adjustment Modal
  const [repTarget, setRepTarget] = useState<AdminUserItem | null>(null);
  const [repDelta, setRepDelta] = useState('10');
  const [repReason, setRepReason] = useState('');
  const [repUnlock, setRepUnlock] = useState(false);
  const [repSaving, setRepSaving] = useState(false);
  const [repLogs, setRepLogs] = useState<ReputationLogItem[]>([]);
  const [repLogsLoading, setRepLogsLoading] = useState(false);

  useEffect(() => {
    adminManagementApi
      .listFaculties()
      .then(setFaculties)
      .catch(() => {});
  }, []);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await adminManagementApi.listUsers({
        search: debouncedSearch.trim() || undefined,
        role: roleFilter || undefined,
        facultyId: facultyFilter || undefined,
        isActive: statusFilter === '' ? undefined : statusFilter === 'active',
        page,
        pageSize: 15,
      });
      setUsers(res.items);
      setTotalPages(Math.max(1, res.totalPages));
      setTotalCount(res.totalCount);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách tài khoản.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, [debouncedSearch, roleFilter, facultyFilter, statusFilter, page]);

  function openCreateModal() {
    setForm({
      studentCode: '',
      email: '',
      password: '',
      fullName: '',
      phoneNumber: '',
      role: 'Student',
      facultyId: '',
      isActive: true,
    });
    setUserModal({ open: true, editing: null });
  }

  function openEditModal(u: AdminUserItem) {
    setForm({
      studentCode: u.studentCode ?? '',
      email: u.email,
      password: '',
      fullName: u.fullName,
      phoneNumber: u.phoneNumber ?? '',
      role: u.role,
      facultyId: u.facultyId ?? '',
      isActive: u.isActive,
    });
    setUserModal({ open: true, editing: u });
  }

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (userModal.editing) {
        await adminManagementApi.updateUser(userModal.editing.id, {
          studentCode: form.studentCode.trim() || null,
          fullName: form.fullName,
          phoneNumber: form.phoneNumber.trim() || null,
          role: form.role,
          facultyId: form.facultyId || null,
          isActive: form.isActive,
        });
        toast.success('Cập nhật tài khoản thành công.');
      } else {
        await adminManagementApi.createUser({
          studentCode: form.studentCode.trim() || null,
          email: form.email,
          password: form.password,
          fullName: form.fullName,
          phoneNumber: form.phoneNumber.trim() || null,
          role: form.role,
          facultyId: form.facultyId || null,
        });
        toast.success('Tạo tài khoản mới thành công.');
      }
      setUserModal({ open: false, editing: null });
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu tài khoản thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmStatusToggle() {
    if (!statusTarget) return;
    setTogglingStatus(true);
    try {
      const nextActive = !statusTarget.isActive;
      await adminManagementApi.updateUserStatus(statusTarget.id, nextActive);
      toast.success(
        nextActive
          ? `Đã mở khóa tài khoản "${statusTarget.fullName}".`
          : `Đã khóa tài khoản "${statusTarget.fullName}" và thu hồi toàn bộ phiên đăng nhập.`
      );
      setStatusTarget(null);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thay đổi trạng thái tài khoản.');
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleDownloadTemplate() {
    try {
      await adminManagementApi.downloadStudentImportTemplate();
      toast.success('Đã tải xuống tệp Excel mẫu.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được tệp mẫu.');
    }
  }

  function handleImportFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setImportFile(file);
    setImportResult(null);
  }

  async function handleImportExcelSubmit(e: FormEvent) {
    e.preventDefault();
    if (!importFile) {
      toast.error('Vui lòng chọn tệp Excel (.xlsx).');
      return;
    }

    setImporting(true);
    try {
      const result = await adminManagementApi.importStudentsExcel(importFile);
      setImportResult(result);
      if (result.successCount > 0) {
        toast.success(`Nhập thành công ${result.successCount}/${result.totalRows} sinh viên.`);
        await loadUsers();
      } else {
        toast.warning('Không có dòng hợp lệ nào được nhập. Vui lòng kiểm tra bảng lỗi.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Nhập dữ liệu Excel thất bại.');
    } finally {
      setImporting(false);
    }
  }

  async function openReputationModal(u: AdminUserItem) {
    const isCurrentlyLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil) > new Date());
    setRepTarget(u);
    setRepDelta('10');
    setRepReason('');
    setRepUnlock(isCurrentlyLocked);
    setRepLogs([]);
    setRepLogsLoading(true);
    try {
      const logs = await authApi.getReputationLogs(u.id);
      setRepLogs(logs);
    } catch {
      setRepLogs([]);
    } finally {
      setRepLogsLoading(false);
    }
  }

  async function handleAdjustReputation(e: FormEvent) {
    e.preventDefault();
    if (!repTarget) return;
    const parsedDelta = Number(repDelta);
    if (!Number.isInteger(parsedDelta) || parsedDelta === 0 || parsedDelta < -100 || parsedDelta > 100) {
      toast.error('Điểm điều chỉnh phải là số nguyên khác 0 trong khoảng -100 đến +100.');
      return;
    }
    if (repReason.trim().length < 5) {
      toast.error('Vui lòng nhập lý do điều chỉnh ít nhất 5 ký tự.');
      return;
    }

    setRepSaving(true);
    try {
      const updated = await adminManagementApi.adjustReputation(repTarget.id, {
        delta: parsedDelta,
        reason: repReason.trim(),
        unlockAccount: repUnlock,
      });
      toast.success(
        `Đã điều chỉnh điểm uy tín của ${updated.fullName} thành ${updated.reputationScore}/100.`
      );
      setRepTarget(null);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể điều chỉnh điểm uy tín.');
    } finally {
      setRepSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#181512] dark:text-white">
            Quản lý Tài khoản 4 Vai trò DNU
          </h1>
          <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
            Quản lý tài khoản Quản trị viên CTSV, Chủ nhiệm Sự kiện, Người Soát Vé và Sinh viên DNU; hỗ trợ nhập danh sách từ Excel.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setImportFile(null);
              setImportResult(null);
              setImportModalOpen(true);
            }}
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Nhập Excel Sinh viên
          </Button>
          <Button onClick={openCreateModal}>
            <UserPlus className="h-4 w-4" />
            Tạo tài khoản
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-[#FAD4B8] bg-[#FFF5EE] px-4 py-3 text-xs leading-relaxed text-[#7C2D12] dark:border-[#F36F21]/30 dark:bg-[#F36F21]/12 dark:text-[#FFD0AD]">
        <strong>Lưu ý phân quyền theo sự kiện:</strong> Vai trò tài khoản tại đây chỉ xác định cổng làm việc mặc định. Để giao quyền <strong>Chủ nhiệm, Soát vé, Lễ tân VIP hay Trợ lý</strong> cho từng sự kiện cụ thể (cô lập, không ảnh hưởng sự kiện khác), vui lòng cấu hình trong mục <strong>[Phân quyền Sự kiện]</strong> của sự kiện đó.
      </div>

      {/* Filters */}
      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8078] dark:text-[#8E847C]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo MSSV/Mã NV, Họ tên hoặc Email..."
              className="w-full rounded-xl border border-[#E2DAD1] bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none dark:border-[#38322D] dark:bg-[#161412]"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as '' | UserRole);
              setPage(1);
            }}
            aria-label="Lọc theo vai trò"
            className="rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
          >
            <option value="">Tất cả 4 vai trò</option>
            <option value="Admin">Quản trị viên (Phòng CTSV)</option>
            <option value="EventManager">Chủ nhiệm Sự kiện</option>
            <option value="TicketScanner">Người Soát Vé</option>
            <option value="Student">Sinh viên DNU</option>
          </select>

          <select
            value={facultyFilter}
            onChange={(e) => {
              setFacultyFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc theo Khoa / Đơn vị"
            className="rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
          >
            <option value="">Tất cả Khoa / Đơn vị</option>
            {faculties.map((f) => (
              <option key={f.id} value={f.id}>
                {f.code} — {f.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | 'active' | 'inactive');
              setPage(1);
            }}
            aria-label="Lọc theo trạng thái"
            className="rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Đã khóa</option>
          </select>
        </div>

        <div className="flex items-center justify-end text-xs text-[#7A7068] dark:text-[#9C9289]">
          <span>Tổng cộng: {totalCount} tài khoản</span>
        </div>
      </Card>

      {loading ? (
        <SkeletonRow variant="table" columns={7} count={6} />
      ) : users.length === 0 ? (
        <Card className="text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
          Không tìm thấy tài khoản nào phù hợp.
        </Card>
      ) : (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-[#EFEAE4] text-left text-sm dark:divide-[#2B2623]">
              <thead className="bg-[#F7F4F0] text-xs uppercase text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
                <tr>
                  <th className="px-4 py-3">Họ tên / Email</th>
                  <th className="px-4 py-3">MSSV / Mã NV</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Khoa / Đơn vị</th>
                  <th className="px-4 py-3">Uy tín</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
                {users.map((u) => {
                  const isRepLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil) > new Date());
                  return (
                    <tr key={u.id} className="hover:bg-[#FAF7F4] dark:hover:bg-[#221F1C]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#181512] dark:text-white">{u.fullName}</p>
                        <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#3F3832] dark:text-[#C7BEB6]">
                        {u.studentCode || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={getRoleBadgeTone(u.role)}>{getRoleDisplayLabel(u.role)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                        {u.facultyName || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {u.role === 'Student' ? (
                          <div className="space-y-1">
                            <span
                              className={`font-bold ${
                                u.reputationScore >= 80
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : u.reputationScore >= 55
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {u.reputationScore}/100
                            </span>
                            {isRepLocked && (
                              <div>
                                <Badge tone="danger">Khóa ĐK</Badge>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#8A8078] dark:text-[#8E847C]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={u.isActive ? 'success' : 'danger'}>
                          {u.isActive ? 'Hoạt động' : 'Bị khóa'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {u.role === 'Student' && (
                            <Button variant="outline" size="sm" onClick={() => void openReputationModal(u)}>
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                              Uy tín
                            </Button>
                          )}
                          <Button variant="outline" size="sm" onClick={() => openEditModal(u)}>
                            <Edit3 className="h-3.5 w-3.5" />
                            Sửa
                          </Button>
                          <Button
                            variant={u.isActive ? 'danger' : 'secondary'}
                            size="sm"
                            onClick={() => setStatusTarget(u)}
                          >
                            {u.isActive ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                            {u.isActive ? 'Khóa' : 'Mở'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Trang trước
              </Button>
              <span className="text-xs font-medium text-[#5C534D] dark:text-[#C7BEB6]">
                Trang {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </Button>
            </div>
          )}
        </>
      )}

      {/* Create / Edit User Modal */}
      {userModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleSaveUser}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
                {userModal.editing ? 'Cập nhật tài khoản' : 'Tạo tài khoản mới'}
              </h2>
              <button type="button" onClick={() => setUserModal({ open: false, editing: null })}>
                <X className="h-5 w-5 text-[#7A7068] dark:text-[#9C9289]" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-amber-200">
              Lưu ý: Vai trò tài khoản chỉ xác định cổng mặc định. Để giao quyền Chủ nhiệm, Soát vé, Lễ tân VIP hay Trợ lý cho từng sự kiện cụ thể, vui lòng cấu hình trong mục <strong>[Phân quyền Sự kiện]</strong> của sự kiện đó.
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Vai trò *
                </label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                >
                  <option value="Student">Sinh viên DNU</option>
                  <option value="TicketScanner">Người Soát Vé</option>
                  <option value="EventManager">Chủ nhiệm Sự kiện</option>
                  <option value="Admin">Quản trị viên CTSV</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  MSSV / Mã nhân sự {form.role === 'Student' ? '*' : ''}
                </label>
                <input
                  type="text"
                  required={form.role === 'Student'}
                  placeholder={form.role === 'Student' ? '1671020099' : 'NV202603'}
                  value={form.studentCode}
                  onChange={(e) => setForm({ ...form, studentCode: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Họ và tên *
              </label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
              />
            </div>

            {!userModal.editing && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                    Email DNU *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="user@dainam.edu.vn"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                    Mật khẩu (≥ 8 ký tự) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Khoa / Đơn vị trực thuộc
                </label>
                <select
                  value={form.facultyId}
                  onChange={(e) => setForm({ ...form, facultyId: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                >
                  <option value="">-- Không chọn --</option>
                  {faculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} — {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
              <Button type="button" variant="outline" onClick={() => setUserModal({ open: false, editing: null })}>
                Đóng
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu tài khoản'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Import Students Excel Modal */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                Nhập danh sách Sinh viên từ Excel (.xlsx)
              </h2>
              <button type="button" onClick={() => setImportModalOpen(false)}>
                <X className="h-5 w-5 text-[#7A7068] dark:text-[#9C9289]" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F4F0] p-3.5 text-xs text-[#5C534D] dark:bg-[#211E1B] dark:text-[#C7BEB6]">
              <span>
                Tệp mẫu giữ nguyên tiêu đề cột:{' '}
                <strong>StudentCode, FullName, Email, FacultyCode, PhoneNumber, InitialPassword</strong>.
              </span>
              <Button type="button" variant="outline" size="sm" onClick={() => void handleDownloadTemplate()}>
                <Download className="h-3.5 w-3.5" />
                Tải tệp mẫu .xlsx
              </Button>
            </div>

            <form onSubmit={handleImportExcelSubmit} className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E2DAD1] p-6 text-center hover:border-brand-400 dark:border-[#38322D]">
                <Upload className="h-6 w-6 text-brand-600" />
                <span className="text-sm font-medium text-[#3F3832] dark:text-[#D5CCC4]">
                  {importFile ? importFile.name : 'Nhấn để chọn tệp .xlsx danh sách sinh viên'}
                </span>
                <span className="text-xs text-[#8A8078] dark:text-[#8E847C]">Dung lượng tối đa 5MB</span>
                <input
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={handleImportFileSelect}
                />
              </label>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setImportModalOpen(false)}>
                  Đóng
                </Button>
                <Button type="submit" disabled={importing || !importFile}>
                  {importing ? 'Đang xử lý...' : 'Bắt đầu nhập dữ liệu'}
                </Button>
              </div>
            </form>

            {importResult && (
              <div className="space-y-3 border-t border-[#EFEAE4] pt-4 dark:border-[#2B2623]">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-[#F7F4F0] p-3 dark:bg-[#211E1B]">
                    <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Tổng số dòng</p>
                    <p className="mt-1 text-xl font-bold text-[#181512] dark:text-[#FAF6F3]">
                      {importResult.totalRows}
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-500/15">
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">Thành công</p>
                    <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-300">
                      {importResult.successCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-3 dark:bg-rose-500/15">
                    <p className="text-xs text-rose-700 dark:text-rose-300">Lỗi bị bỏ qua</p>
                    <p className="mt-1 text-xl font-bold text-rose-700 dark:text-rose-300">
                      {importResult.failureCount}
                    </p>
                  </div>
                </div>

                {importResult.errors.length > 0 && (
                  <div className="max-h-56 overflow-y-auto rounded-xl border border-rose-200 dark:border-rose-900/60">
                    <table className="min-w-full divide-y divide-rose-100 text-left text-xs">
                      <thead className="bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                        <tr>
                          <th className="px-3 py-2">Dòng</th>
                          <th className="px-3 py-2">MSSV</th>
                          <th className="px-3 py-2">Email</th>
                          <th className="px-3 py-2">Nguyên nhân lỗi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rose-50 bg-white dark:bg-[#1B1917]">
                        {importResult.errors.map((err, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-mono font-bold">#{err.rowNumber}</td>
                            <td className="px-3 py-2 font-mono">{err.studentCode || '—'}</td>
                            <td className="px-3 py-2">{err.email || '—'}</td>
                            <td className="px-3 py-2 text-rose-700 dark:text-rose-300">{err.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Adjust Reputation Modal */}
      {repTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!repSaving) setRepTarget(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAdjustReputation}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <div>
                <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
                  Điều chỉnh Điểm Uy tín
                </h2>
                <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                  {repTarget.fullName} ({repTarget.studentCode || repTarget.email})
                </p>
              </div>
              <button type="button" disabled={repSaving} onClick={() => setRepTarget(null)}>
                <X className="h-5 w-5 text-[#7A7068] dark:text-[#9C9289]" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F4F0] p-3 text-xs dark:bg-[#211E1B]">
              <span>
                Điểm uy tín hiện tại:{' '}
                <strong className="text-sm text-[#181512] dark:text-[#FAF6F3]">
                  {repTarget.reputationScore} / 100
                </strong>
              </span>
              {repTarget.lockedUntil && new Date(repTarget.lockedUntil) > new Date() ? (
                <Badge tone="danger">Khóa ĐK đến {formatDateTime(repTarget.lockedUntil)}</Badge>
              ) : (
                <Badge tone="success">Không bị khóa đăng ký</Badge>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Điểm cộng / trừ (-100 đến +100) *
                </label>
                <input
                  type="number"
                  required
                  min={-100}
                  max={100}
                  value={repDelta}
                  onChange={(e) => setRepDelta(e.target.value)}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#3F3832] dark:text-[#D5CCC4]">
                  <input
                    type="checkbox"
                    checked={repUnlock}
                    onChange={(e) => setRepUnlock(e.target.checked)}
                    className="h-4 w-4 rounded border-[#E2DAD1] text-brand-600 dark:border-[#38322D]"
                  />
                  Gỡ khóa quyền đăng ký ngay
                </label>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Lý do điều chỉnh (tối thiểu 5 ký tự) *
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={500}
                value={repReason}
                onChange={(e) => setRepReason(e.target.value)}
                placeholder="VD: Cộng bù điểm do lỗi hệ thống quét QR hoặc xử lý kỷ luật bổ sung..."
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
              />
            </div>

            <div className="space-y-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
              <p className="text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Lịch sử biến động gần đây
              </p>
              {repLogsLoading ? (
                <p className="text-xs text-[#8A8078] dark:text-[#8E847C]">Đang tải sổ cái...</p>
              ) : repLogs.length === 0 ? (
                <p className="text-xs text-[#8A8078] dark:text-[#8E847C]">
                  Chưa có biến động điểm uy tín nào.
                </p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {repLogs.slice(0, 8).map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F4F0] px-2.5 py-1.5 text-xs dark:bg-[#211E1B]"
                    >
                      <div className="min-w-0">
                        <span
                          className={`font-bold ${
                            log.delta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {log.delta >= 0 ? `+${log.delta}` : log.delta}
                        </span>{' '}
                        <span className="text-[#3F3832] dark:text-[#D5CCC4]">{log.note}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[#7A7068] dark:text-[#9C9289]">
                        → {log.scoreAfter}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
              <Button type="button" variant="outline" disabled={repSaving} onClick={() => setRepTarget(null)}>
                Đóng
              </Button>
              <Button type="submit" disabled={repSaving}>
                {repSaving ? 'Đang lưu...' : 'Xác nhận điều chỉnh'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Lock / Unlock Confirm Modal */}
      <ConfirmModal
        open={Boolean(statusTarget)}
        title={statusTarget?.isActive ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản'}
        description={
          statusTarget ? (
            statusTarget.isActive ? (
              <>
                Khóa tài khoản <strong>{statusTarget.fullName}</strong> ({statusTarget.email}) sẽ lập tức thu
                hồi toàn bộ phiên đăng nhập đang hoạt động.
              </>
            ) : (
              <>
                Mở khóa lại tài khoản <strong>{statusTarget.fullName}</strong> ({statusTarget.email})?
              </>
            )
          ) : null
        }
        confirmLabel={statusTarget?.isActive ? 'Khóa tài khoản' : 'Mở khóa'}
        confirmVariant={statusTarget?.isActive ? 'danger' : 'primary'}
        loading={togglingStatus}
        onConfirm={handleConfirmStatusToggle}
        onClose={() => setStatusTarget(null)}
      />
    </div>
  );
}
