import { FormEvent, useEffect, useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Edit3,
  GraduationCap,
  Lock,
  Plus,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { adminManagementApi } from '@/features/admin-management/api';
import {
  AdminDrlCategoryItem,
  AdminFacultyItem,
  AdminSemesterItem,
} from '@/features/admin-management/types';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';

type TabKey = 'semesters' | 'faculties' | 'drlCategories';

function toDateInput(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(iso));
}

export function AdminMasterDataPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('semesters');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [semesters, setSemesters] = useState<AdminSemesterItem[]>([]);
  const [faculties, setFaculties] = useState<AdminFacultyItem[]>([]);
  const [drlCategories, setDrlCategories] = useState<AdminDrlCategoryItem[]>([]);

  // Modal states
  const [semesterModal, setSemesterModal] = useState<{ open: boolean; editing: AdminSemesterItem | null }>({
    open: false,
    editing: null,
  });
  const [semesterForm, setSemesterForm] = useState({
    code: '',
    name: '',
    startDate: '',
    endDate: '',
    isCurrent: false,
  });

  const [facultyModal, setFacultyModal] = useState<{ open: boolean; editing: AdminFacultyItem | null }>({
    open: false,
    editing: null,
  });
  const [facultyForm, setFacultyForm] = useState({
    code: '',
    name: '',
    description: '',
    contactEmail: '',
    isActive: true,
  });

  const [drlModal, setDrlModal] = useState<{ open: boolean; editing: AdminDrlCategoryItem | null }>({
    open: false,
    editing: null,
  });
  const [drlForm, setDrlForm] = useState({ code: '', name: '', description: '', maxPoints: '20' });

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'faculty' | 'drl';
    id: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [sems, facs, drls] = await Promise.all([
        adminManagementApi.listSemesters(),
        adminManagementApi.listFaculties(),
        adminManagementApi.listDrlCategories(),
      ]);
      setSemesters(sems);
      setFaculties(facs);
      setDrlCategories(drls);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được dữ liệu danh mục.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function openCreateSemester() {
    const start = new Date();
    const end = new Date(start.getTime() + 150 * 24 * 3600 * 1000);
    setSemesterForm({
      code: '',
      name: '',
      startDate: toDateInput(start.toISOString()),
      endDate: toDateInput(end.toISOString()),
      isCurrent: false,
    });
    setSemesterModal({ open: true, editing: null });
  }

  function openEditSemester(item: AdminSemesterItem) {
    setSemesterForm({
      code: item.code,
      name: item.name,
      startDate: toDateInput(item.startDate),
      endDate: toDateInput(item.endDate),
      isCurrent: item.isCurrent,
    });
    setSemesterModal({ open: true, editing: item });
  }

  async function handleSaveSemester(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const startIso = new Date(`${semesterForm.startDate}T00:00:00Z`).toISOString();
      const endIso = new Date(`${semesterForm.endDate}T23:59:59Z`).toISOString();
      if (semesterModal.editing) {
        await adminManagementApi.updateSemester(semesterModal.editing.id, {
          code: semesterForm.code,
          name: semesterForm.name,
          startDate: startIso,
          endDate: endIso,
        });
        toast.success('Cập nhật học kỳ thành công.');
      } else {
        await adminManagementApi.createSemester({
          code: semesterForm.code,
          name: semesterForm.name,
          startDate: startIso,
          endDate: endIso,
          isCurrent: semesterForm.isCurrent,
        });
        toast.success('Tạo học kỳ mới thành công.');
      }
      setSemesterModal({ open: false, editing: null });
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu học kỳ thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSetCurrentSemester(item: AdminSemesterItem) {
    try {
      await adminManagementApi.setCurrentSemester(item.id);
      toast.success(`Đã đặt "${item.name}" làm học kỳ hiện tại.`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đặt học kỳ hiện tại.');
    }
  }

  async function handleToggleSemesterLock(item: AdminSemesterItem) {
    try {
      await adminManagementApi.toggleSemesterLock(item.id, !item.isLocked);
      toast.success(
        !item.isLocked ? `Đã chốt sổ ĐRL "${item.code}".` : `Đã mở khóa sổ ĐRL "${item.code}".`
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thay đổi trạng thái khóa sổ.');
    }
  }

  function openCreateFaculty() {
    setFacultyForm({ code: '', name: '', description: '', contactEmail: '', isActive: true });
    setFacultyModal({ open: true, editing: null });
  }

  function openEditFaculty(item: AdminFacultyItem) {
    setFacultyForm({
      code: item.code,
      name: item.name,
      description: item.description ?? '',
      contactEmail: item.contactEmail ?? '',
      isActive: item.isActive,
    });
    setFacultyModal({ open: true, editing: item });
  }

  async function handleSaveFaculty(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: facultyForm.code,
        name: facultyForm.name,
        description: facultyForm.description.trim() || null,
        contactEmail: facultyForm.contactEmail.trim() || null,
        isActive: facultyForm.isActive,
      };
      if (facultyModal.editing) {
        await adminManagementApi.updateFaculty(facultyModal.editing.id, payload);
        toast.success('Cập nhật Khoa / Đơn vị thành công.');
      } else {
        await adminManagementApi.createFaculty(payload);
        toast.success('Tạo Khoa / Đơn vị mới thành công.');
      }
      setFacultyModal({ open: false, editing: null });
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu Khoa / Đơn vị thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleFacultyStatus(item: AdminFacultyItem) {
    try {
      await adminManagementApi.toggleFacultyStatus(item.id, !item.isActive);
      toast.success(!item.isActive ? `Đã mở hoạt động "${item.name}".` : `Đã tạm khóa "${item.name}".`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đổi trạng thái Khoa / Đơn vị.');
    }
  }

  function openCreateDrl() {
    setDrlForm({ code: '', name: '', description: '', maxPoints: '20' });
    setDrlModal({ open: true, editing: null });
  }

  function openEditDrl(item: AdminDrlCategoryItem) {
    setDrlForm({
      code: item.code,
      name: item.name,
      description: item.description ?? '',
      maxPoints: item.maxPoints.toString(),
    });
    setDrlModal({ open: true, editing: item });
  }

  async function handleSaveDrl(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: drlForm.code,
        name: drlForm.name,
        description: drlForm.description.trim() || null,
        maxPoints: Number(drlForm.maxPoints),
      };
      if (drlModal.editing) {
        await adminManagementApi.updateDrlCategory(drlModal.editing.id, payload);
        toast.success('Cập nhật tiêu chí ĐRL thành công.');
      } else {
        await adminManagementApi.createDrlCategory(payload);
        toast.success('Tạo tiêu chí ĐRL mới thành công.');
      }
      setDrlModal({ open: false, editing: null });
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu tiêu chí ĐRL thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'faculty') {
        await adminManagementApi.deleteFaculty(deleteTarget.id);
        toast.success(`Đã xóa Khoa / Đơn vị "${deleteTarget.name}".`);
      } else {
        await adminManagementApi.deleteDrlCategory(deleteTarget.id);
        toast.success(`Đã xóa tiêu chí "${deleteTarget.name}".`);
      }
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa mục này.');
    } finally {
      setDeleting(false);
    }
  }

  const tabs: Array<{ key: TabKey; label: string; count: number; icon: typeof CalendarRange }> = [
    { key: 'semesters', label: 'Học kỳ', count: semesters.length, icon: CalendarRange },
    { key: 'faculties', label: 'Khoa / Đơn vị DNU', count: faculties.length, icon: GraduationCap },
    { key: 'drlCategories', label: 'Tiêu chí ĐRL', count: drlCategories.length, icon: ClipboardList },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#181512] dark:text-white">Quản trị Danh mục Hệ thống</h1>
        <p className="text-sm text-[#7A7068] dark:text-[#9C9289]">
          Quản lý Học kỳ chốt sổ ĐRL, Khoa / Viện / Phòng ban DNU và bộ tiêu chí Điểm rèn luyện.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#EFEAE4] pb-2 dark:border-[#2B2623]">
        {tabs.map(({ key, label, count, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === key
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-[#5C534D] hover:bg-[#F3EFEA] dark:bg-[#1B1917] dark:text-[#C7BEB6] dark:hover:bg-[#221F1C]'
            )}
          >
            <Icon className="h-4 w-4" />
            {label} ({count})
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonRow variant="table" columns={4} count={4} />
      ) : (
        <>
          {/* TAB 1: SEMESTERS */}
          {activeTab === 'semesters' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button onClick={openCreateSemester}>
                  <Plus className="h-4 w-4" />
                  Thêm học kỳ
                </Button>
              </div>
              <div className="space-y-3">
                {semesters.map((sem) => (
                  <Card
                    key={sem.id}
                    className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="brand">{sem.code}</Badge>
                        {sem.isCurrent && <Badge tone="success">Học kỳ hiện tại</Badge>}
                        {sem.isLocked ? (
                          <Badge tone="warning">Đã chốt sổ ĐRL</Badge>
                        ) : (
                          <Badge tone="neutral">Đang mở</Badge>
                        )}
                      </div>
                      <h2 className="font-semibold text-[#181512] dark:text-[#FAF6F3]">{sem.name}</h2>
                      <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                        {formatShortDate(sem.startDate)} — {formatShortDate(sem.endDate)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!sem.isCurrent && (
                        <Button size="sm" onClick={() => void handleSetCurrentSemester(sem)}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Đặt hiện tại
                        </Button>
                      )}
                      <Button
                        variant={sem.isLocked ? 'outline' : 'secondary'}
                        size="sm"
                        onClick={() => void handleToggleSemesterLock(sem)}
                      >
                        {sem.isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                        {sem.isLocked ? 'Mở sổ ĐRL' : 'Chốt sổ ĐRL'}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openEditSemester(sem)}>
                        <Edit3 className="h-3.5 w-3.5" />
                        Sửa
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: FACULTIES */}
          {activeTab === 'faculties' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button onClick={openCreateFaculty}>
                  <Plus className="h-4 w-4" />
                  Thêm Khoa / Đơn vị
                </Button>
              </div>
              <Card className="overflow-x-auto p-0">
                <table className="min-w-full divide-y divide-[#EFEAE4] text-left text-sm dark:divide-[#2B2623]">
                  <thead className="bg-[#F7F4F0] text-xs uppercase text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
                    <tr>
                      <th className="px-4 py-3">Mã đơn vị</th>
                      <th className="px-4 py-3">Tên Khoa / Đơn vị</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
                    {faculties.map((f) => (
                      <tr key={f.id} className="hover:bg-[#FAF7F4] dark:hover:bg-[#221F1C]">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-brand-700 dark:text-brand-400">
                          {f.code}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#181512] dark:text-[#FAF6F3]">{f.name}</p>
                          <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
                            {f.contactEmail || f.description || '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={f.isActive ? 'success' : 'danger'}>
                            {f.isActive ? 'Hoạt động' : 'Tạm khóa'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => openEditFaculty(f)}>
                              <Edit3 className="h-3.5 w-3.5" />
                              Sửa
                            </Button>
                            <Button
                              variant={f.isActive ? 'secondary' : 'outline'}
                              size="sm"
                              onClick={() => void handleToggleFacultyStatus(f)}
                            >
                              {f.isActive ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                              {f.isActive ? 'Khóa' : 'Mở'}
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setDeleteTarget({ type: 'faculty', id: f.id, name: f.name })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Xóa
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          )}

          {/* TAB 3: DRL CATEGORIES */}
          {activeTab === 'drlCategories' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button onClick={openCreateDrl}>
                  <Plus className="h-4 w-4" />
                  Thêm Tiêu chí ĐRL
                </Button>
              </div>
              <Card className="overflow-x-auto p-0">
                <table className="min-w-full divide-y divide-[#EFEAE4] text-left text-sm dark:divide-[#2B2623]">
                  <thead className="bg-[#F7F4F0] text-xs uppercase text-[#7A7068] dark:bg-[#211E1B] dark:text-[#9C9289]">
                    <tr>
                      <th className="px-4 py-3">Mã</th>
                      <th className="px-4 py-3">Tên tiêu chí</th>
                      <th className="px-4 py-3">Trần điểm tối đa</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
                    {drlCategories.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FAF7F4] dark:hover:bg-[#221F1C]">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-brand-700 dark:text-brand-400">
                          {c.code}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#181512] dark:text-[#FAF6F3]">{c.name}</p>
                          {c.description && (
                            <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">{c.description}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="brand">{c.maxPoints} điểm</Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-2">
                            <Button variant="outline" size="sm" onClick={() => openEditDrl(c)}>
                              <Edit3 className="h-3.5 w-3.5" />
                              Sửa
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setDeleteTarget({ type: 'drl', id: c.id, name: c.name })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Xóa
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          )}
        </>
      )}

      {/* Semester Modal */}
      {semesterModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleSaveSemester}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
                {semesterModal.editing ? 'Chỉnh sửa học kỳ' : 'Thêm học kỳ mới'}
              </h2>
              <button type="button" onClick={() => setSemesterModal({ open: false, editing: null })}>
                <X className="h-5 w-5 text-[#7A7068] dark:text-[#9C9289]" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Mã học kỳ *
              </label>
              <input
                type="text"
                required
                placeholder="VD: 2026-2027-HK1"
                value={semesterForm.code}
                onChange={(e) => setSemesterForm({ ...semesterForm, code: e.target.value })}
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Tên học kỳ *
              </label>
              <input
                type="text"
                required
                placeholder="VD: Học kỳ 1 - Năm học 2026-2027"
                value={semesterForm.name}
                onChange={(e) => setSemesterForm({ ...semesterForm, name: e.target.value })}
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Từ ngày *
                </label>
                <input
                  type="date"
                  required
                  value={semesterForm.startDate}
                  onChange={(e) => setSemesterForm({ ...semesterForm, startDate: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Đến ngày *
                </label>
                <input
                  type="date"
                  required
                  value={semesterForm.endDate}
                  onChange={(e) => setSemesterForm({ ...semesterForm, endDate: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
            </div>
            {!semesterModal.editing && (
              <label className="flex items-center gap-2 text-sm text-[#3F3832] dark:text-[#D5CCC4]">
                <input
                  type="checkbox"
                  checked={semesterForm.isCurrent}
                  onChange={(e) => setSemesterForm({ ...semesterForm, isCurrent: e.target.checked })}
                  className="h-4 w-4 rounded border-[#E2DAD1] text-brand-600 dark:border-[#38322D]"
                />
                Đặt làm học kỳ hiện tại
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSemesterModal({ open: false, editing: null })}
              >
                Đóng
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu học kỳ'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Faculty Modal */}
      {facultyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleSaveFaculty}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
                {facultyModal.editing ? 'Chỉnh sửa Khoa / Đơn vị' : 'Thêm Khoa / Đơn vị DNU'}
              </h2>
              <button type="button" onClick={() => setFacultyModal({ open: false, editing: null })}>
                <X className="h-5 w-5 text-[#7A7068] dark:text-[#9C9289]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Mã đơn vị *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: CNTT"
                  value={facultyForm.code}
                  onChange={(e) => setFacultyForm({ ...facultyForm, code: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Email liên hệ
                </label>
                <input
                  type="email"
                  placeholder="cntt@dainam.edu.vn"
                  value={facultyForm.contactEmail}
                  onChange={(e) => setFacultyForm({ ...facultyForm, contactEmail: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Tên Khoa / Viện / Phòng ban *
              </label>
              <input
                type="text"
                required
                value={facultyForm.name}
                onChange={(e) => setFacultyForm({ ...facultyForm, name: e.target.value })}
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Mô tả
              </label>
              <textarea
                rows={3}
                value={facultyForm.description}
                onChange={(e) => setFacultyForm({ ...facultyForm, description: e.target.value })}
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFacultyModal({ open: false, editing: null })}
              >
                Đóng
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* DRL Category Modal */}
      {drlModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleSaveDrl}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
                {drlModal.editing ? 'Chỉnh sửa tiêu chí ĐRL' : 'Thêm tiêu chí ĐRL'}
              </h2>
              <button type="button" onClick={() => setDrlModal({ open: false, editing: null })}>
                <X className="h-5 w-5 text-[#7A7068] dark:text-[#9C9289]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Mã tiêu chí *
                </label>
                <input
                  type="text"
                  required
                  value={drlForm.code}
                  onChange={(e) => setDrlForm({ ...drlForm, code: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Trần điểm tối đa *
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={drlForm.maxPoints}
                  onChange={(e) => setDrlForm({ ...drlForm, maxPoints: e.target.value })}
                  className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Tên tiêu chí *
              </label>
              <input
                type="text"
                required
                value={drlForm.name}
                onChange={(e) => setDrlForm({ ...drlForm, name: e.target.value })}
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Mô tả
              </label>
              <textarea
                rows={3}
                value={drlForm.description}
                onChange={(e) => setDrlForm({ ...drlForm, description: e.target.value })}
                className="w-full rounded-lg border border-[#E2DAD1] bg-white px-3 py-2 text-sm dark:border-[#38322D] dark:bg-[#161412]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDrlModal({ open: false, editing: null })}
              >
                Đóng
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa danh mục"
        description={
          deleteTarget ? (
            <>
              Bạn có chắc chắn muốn xóa <strong>{deleteTarget.name}</strong>? Hệ thống sẽ chặn nếu mục
              này đang được tham chiếu bởi sự kiện hoặc sinh viên.
            </>
          ) : null
        }
        confirmLabel="Xóa ngay"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
