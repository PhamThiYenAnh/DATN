import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  Download,
  Edit3,
  QrCode,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { eventsApi } from '@/features/events/api';
import {
  DrlCategoryItem,
  EventStatus,
  EventSummary,
  OrganizationItem,
  UpsertEventPayload,
} from '@/features/events/types';
import { drlApi } from '@/features/drl/api';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const statusTone: Record<EventStatus, 'neutral' | 'warning' | 'success' | 'danger' | 'brand'> = {
  Draft: 'neutral',
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
  Cancelled: 'neutral',
  Completed: 'brand',
};

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function OrganizerEventsPage() {
  const user = useAuthStore((s) => s.user);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [categories, setCategories] = useState<DrlCategoryItem[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    posterUrl: '',
    startTime: '',
    endTime: '',
    registrationDeadline: '',
    locationName: '',
    latitude: '10.776889',
    longitude: '106.700806',
    checkInRadiusMeters: '150',
    maxCapacity: '100',
    drlPoints: '5',
    requireCheckOut: false,
    organizationId: user?.organizationId || '',
    drlCategoryId: '',
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [myEvents, cats, orgs] = await Promise.all([
        eventsApi.getMyEvents(),
        eventsApi.listDrlCategories(),
        eventsApi.listOrganizations(),
      ]);
      setEvents(myEvents);
      setCategories(cats);
      setOrganizations(orgs);
      if (cats.length > 0 && !form.drlCategoryId) {
        setForm((prev) => ({
          ...prev,
          drlCategoryId: cats[0].id,
          organizationId: prev.organizationId || orgs[0]?.id || '',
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
  }, []);

  function openCreateModal() {
    const start = new Date(Date.now() + 3 * 24 * 3600 * 1000);
    const end = new Date(start.getTime() + 3 * 3600 * 1000);
    const deadline = new Date(start.getTime() - 24 * 3600 * 1000);
    setEditingId(null);
    setForm({
      title: '',
      description: '',
      posterUrl: '',
      startTime: toLocalInput(start.toISOString()),
      endTime: toLocalInput(end.toISOString()),
      registrationDeadline: toLocalInput(deadline.toISOString()),
      locationName: 'Hội trường A1',
      latitude: '10.776889',
      longitude: '106.700806',
      checkInRadiusMeters: '150',
      maxCapacity: '100',
      drlPoints: '5',
      requireCheckOut: false,
      organizationId: user?.organizationId || organizations[0]?.id || '',
      drlCategoryId: categories[0]?.id || '',
    });
    setModalOpen(true);
  }

  async function openEditModal(id: string) {
    try {
      const detail = await eventsApi.getById(id);
      setEditingId(detail.id);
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
        drlPoints: detail.drlPoints.toString(),
        requireCheckOut: detail.requireCheckOut,
        organizationId: detail.organizationId,
        drlCategoryId: detail.drlCategoryId,
      });
      setModalOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được chi tiết sự kiện.');
    }
  }

  async function handlePosterFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await eventsApi.uploadPoster(file);
      setForm((prev) => ({ ...prev, posterUrl: url }));
      toast.success('Đã tải ảnh poster lên máy chủ.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload poster thất bại.');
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
        checkInRadiusMeters: Number(form.checkInRadiusMeters) || 100,
        maxCapacity: Number(form.maxCapacity),
        drlPoints: Number(form.drlPoints),
        requireCheckOut: form.requireCheckOut,
        organizationId: form.organizationId || null,
        drlCategoryId: form.drlCategoryId,
      };

      if (editingId) {
        await eventsApi.update(editingId, payload);
        toast.success('Cập nhật sự kiện thành công.');
      } else {
        await eventsApi.create(payload);
        toast.success('Tạo sự kiện thành công (trạng thái Pending chờ Admin duyệt).');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu sự kiện thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleExportExcel(eventId: string, title: string) {
    try {
      await drlApi.downloadEventExcel(eventId, `DRL_${title.slice(0, 30)}.xlsx`);
      toast.success('Đã tải xuống file Excel điểm rèn luyện.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không xuất được Excel.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý Sự kiện</h1>
          <p className="text-sm text-slate-500">
            Tạo, chỉnh sửa sự kiện, chiếu QR động điểm danh và xuất báo cáo ĐRL.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <CalendarPlus className="h-4 w-4" />
          Tạo sự kiện mới
        </Button>
      </div>

      {loading ? (
        <Spinner />
      ) : events.length === 0 ? (
        <Card className="text-center text-sm text-slate-500">Chưa có sự kiện nào được tạo.</Card>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => (
            <Card key={ev.id} className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone[ev.status]}>{ev.status}</Badge>
                  <Badge tone="brand">+{ev.drlPoints} ĐRL</Badge>
                  <span className="text-xs text-slate-500">{ev.organizationName}</span>
                </div>
                <h2 className="text-base font-semibold text-slate-900">{ev.title}</h2>
                <p className="text-xs text-slate-600">
                  {formatDateTime(ev.startTime)} · {ev.locationName} · {ev.registeredCount}/{ev.maxCapacity} chỗ
                </p>
                {ev.status === 'Rejected' && ev.rejectionReason && (
                  <p className="text-xs font-medium text-rose-600">
                    Lý do từ chối: {ev.rejectionReason}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => openEditModal(ev.id)}>
                  <Edit3 className="h-3.5 w-3.5" />
                  Sửa
                </Button>
                <Link to={`/admin/events/${ev.id}/registrations`}>
                  <Button variant="outline" size="sm">
                    <Users className="h-3.5 w-3.5" />
                    Người tham gia
                  </Button>
                </Link>
                <Link to={`/admin/events/${ev.id}/live-qr`}>
                  <Button size="sm">
                    <QrCode className="h-3.5 w-3.5" />
                    Chiếu QR động
                  </Button>
                </Link>
                <Button variant="outline" size="sm" onClick={() => handleExportExcel(ev.id, ev.title)}>
                  <Download className="h-3.5 w-3.5" />
                  Excel ĐRL
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tên sự kiện *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả chi tiết *</label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Tiêu chí ĐRL *</label>
                  <select
                    required
                    value={form.drlCategoryId}
                    onChange={(e) => setForm({ ...form, drlCategoryId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {user?.role === 'Admin' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Đơn vị / CLB *</label>
                    <select
                      value={form.organizationId}
                      onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {organizations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Bắt đầu *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Kết thúc *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Hạn đăng ký *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.registrationDeadline}
                    onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Địa điểm / Hội trường *</label>
                  <input
                    type="text"
                    required
                    value={form.locationName}
                    onChange={(e) => setForm({ ...form, locationName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Bán kính GPS (m)</label>
                  <input
                    type="number"
                    min={10}
                    max={5000}
                    required
                    value={form.checkInRadiusMeters}
                    onChange={(e) => setForm({ ...form, checkInRadiusMeters: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Latitude (GPS)</label>
                  <input
                    type="number"
                    step="any"
                    value={form.latitude}
                    onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Longitude (GPS)</label>
                  <input
                    type="number"
                    step="any"
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Sức chứa *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.maxCapacity}
                    onChange={(e) => setForm({ ...form, maxCapacity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Điểm ĐRL *</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={form.drlPoints}
                    onChange={(e) => setForm({ ...form, drlPoints: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <label className="block text-xs font-semibold text-slate-700">Ảnh Poster</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={form.posterUrl}
                    onChange={(e) => setForm({ ...form, posterUrl: e.target.value })}
                    placeholder="Dán URL hoặc tải ảnh từ máy..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? 'Đang tải...' : 'Upload ảnh'}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={handlePosterFileChange}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.requireCheckOut}
                  onChange={(e) => setForm({ ...form, requireCheckOut: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                Yêu cầu sinh viên Check-out cuối chương trình mới tính hoàn thành (Attended)
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Gửi duyệt sự kiện'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
