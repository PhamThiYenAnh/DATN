import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  Plus,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { vipGuestsApi } from '@/features/vip-guests/api';
import {
  EventVipGuestItem,
  EventVipGuestList,
  VipGuestStatus,
} from '@/features/vip-guests/types';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

const vipStatusMeta: Record<
  VipGuestStatus,
  { label: string; tone: 'warning' | 'success' | 'brand' | 'neutral' }
> = {
  Invited: { label: 'Đã gửi mời', tone: 'warning' },
  CheckedIn: { label: 'Đã điểm danh vào', tone: 'success' },
  CheckedOut: { label: 'Đã điểm danh ra', tone: 'brand' },
  Cancelled: { label: 'Đã hủy mời', tone: 'neutral' },
};

interface EventVipGuestsTabProps {
  eventId: string;
  onStatsChanged?: (stats: { vipCapacity: number; occupiedVipCount: number }) => void;
}

export function EventVipGuestsTab({ eventId, onStatsChanged }: EventVipGuestsTabProps) {
  const [data, setData] = useState<EventVipGuestList | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EventVipGuestItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    titleOrOrganization: '',
    email: '',
    phoneNumber: '',
    seatLabel: '',
    receptionNote: '',
  });

  // Cancel confirmation
  const [cancelTarget, setCancelTarget] = useState<EventVipGuestItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const onStatsChangedRef = useRef(onStatsChanged);
  useEffect(() => {
    onStatsChangedRef.current = onStatsChanged;
  }, [onStatsChanged]);

  const loadVipGuests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vipGuestsApi.listByEvent(eventId);
      setData(res);
      onStatsChangedRef.current?.({
        vipCapacity: res.vipCapacity,
        occupiedVipCount: res.occupiedVipCount,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được danh sách Khách VIP.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void loadVipGuests();
  }, [loadVipGuests]);

  function suggestSeatLabel(): string {
    const used = new Set(
      (data?.guests ?? [])
        .filter((g) => g.status !== 'Cancelled')
        .map((g) => g.seatLabel.trim().toUpperCase())
    );
    for (let i = 1; i <= 500; i++) {
      const candidate = `VIP-A${String(i).padStart(2, '0')}`;
      if (!used.has(candidate)) return candidate;
    }
    return `VIP-${(data?.guests.length ?? 0) + 1}`;
  }

  function openCreateModal() {
    setEditing(null);
    setForm({
      fullName: '',
      titleOrOrganization: '',
      email: '',
      phoneNumber: '',
      seatLabel: suggestSeatLabel(),
      receptionNote: '',
    });
    setModalOpen(true);
  }

  function openEditModal(guest: EventVipGuestItem) {
    setEditing(guest);
    setForm({
      fullName: guest.fullName,
      titleOrOrganization: guest.titleOrOrganization,
      email: guest.email ?? '',
      phoneNumber: guest.phoneNumber ?? '',
      seatLabel: guest.seatLabel,
      receptionNote: guest.receptionNote ?? '',
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await vipGuestsApi.update(eventId, editing.id, {
          fullName: form.fullName,
          titleOrOrganization: form.titleOrOrganization,
          email: form.email || null,
          phoneNumber: form.phoneNumber || null,
          seatLabel: form.seatLabel,
          receptionNote: form.receptionNote || null,
        });
        toast.success(`Đã cập nhật thông tin Đại biểu ${form.fullName}.`);
      } else {
        const created = await vipGuestsApi.create(eventId, {
          fullName: form.fullName,
          titleOrOrganization: form.titleOrOrganization,
          email: form.email || null,
          phoneNumber: form.phoneNumber || null,
          seatLabel: form.seatLabel || null,
          receptionNote: form.receptionNote || null,
        });
        toast.success(`Đã tạo Thiệp mời VIP (${created.ticketCode}) cho ${created.fullName}.`);
      }
      setModalOpen(false);
      await loadVipGuests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lưu thông tin Khách VIP thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await vipGuestsApi.cancel(eventId, cancelTarget.id);
      toast.success(`Đã hủy Thiệp mời VIP của ${cancelTarget.fullName} và giải phóng ghế VIP.`);
      setCancelTarget(null);
      await loadVipGuests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy Thiệp mời VIP.');
    } finally {
      setCancelling(false);
    }
  }

  async function handleCopyLink(guest: EventVipGuestItem) {
    const url = `${window.location.origin}/vip-ticket/${encodeURIComponent(guest.ticketCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(guest.id);
      toast.success('Đã sao chép đường dẫn Thiệp mời VIP!');
      window.setTimeout(() => setCopiedId((prev) => (prev === guest.id ? null : prev)), 2000);
    } catch {
      toast.info(`Đường dẫn Thiệp mời VIP: ${url}`);
    }
  }

  if (loading) {
    return <SkeletonRow variant="table" columns={5} count={4} />;
  }

  const vipDisabled = (data?.vipCapacity ?? 0) <= 0;
  const isVipFull = data ? data.vipCapacity > 0 && data.remainingVipSeats <= 0 : false;

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">Quỹ ghế VIP</p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-amber-900 dark:text-amber-200">
              {data.occupiedVipCount} / {data.vipCapacity}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Đại biểu / Khách mời</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#181512] dark:text-[#FAF6F3]">
              {data.externalVipCount}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">SV nâng hạng VIP</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#F36F21]">
              {data.upgradedStudentVipCount}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">Ghế VIP còn trống</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {data.remainingVipSeats}
            </p>
          </Card>
        </div>
      )}

      {/* Header Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#181512] dark:text-[#FAF6F3]">
            <Crown className="h-4 w-4 text-amber-500" aria-hidden="true" />
            Danh sách Đại biểu & Khách mời VIP
          </h2>
          <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
            Khách VIP không cần tài khoản đăng nhập, có Thiệp mời Điện tử QR công khai và cảnh báo lễ tân khi điểm danh tại cổng.
          </p>
        </div>

        <Button
          size="sm"
          disabled={vipDisabled || isVipFull}
          onClick={openCreateModal}
          className="bg-amber-600 text-white hover:bg-amber-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo Thiệp mời Khách VIP
        </Button>
      </div>

      {vipDisabled && (
        <Card className="border-amber-300 bg-amber-50/70 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
          Sự kiện này đang đặt <strong>Quỹ ghế Khách VIP = 0</strong>. Vui lòng mở <strong>Chỉnh sửa sự kiện</strong> và cấu hình số lượng ghế khu VIP (VD: 20 ghế) trước khi phát hành Thiệp mời Đại biểu.
        </Card>
      )}

      {/* VIP Guest Table */}
      {!data || data.guests.length === 0 ? (
        <Card className="py-10 text-center text-sm text-[#7A7068] dark:text-[#9C9289]">
          <Sparkles className="mx-auto mb-2 h-7 w-7 text-amber-500" aria-hidden="true" />
          Chưa có Thiệp mời Đại biểu / Khách VIP nào được phát hành cho sự kiện này.
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="min-w-full divide-y divide-[#EFEAE4] text-left text-sm dark:divide-[#2B2623]">
            <thead className="bg-[#FFFBEB] text-xs uppercase text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <tr>
                <th className="px-4 py-3">Đại biểu / Đơn vị</th>
                <th className="px-4 py-3">Ghế & Mã Thiệp</th>
                <th className="px-4 py-3">Trạng thái đón tiếp</th>
                <th className="px-4 py-3">Ghi chú Lễ tân</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE4] dark:divide-[#2B2623]">
              {data.guests.map((g) => {
                const st = vipStatusMeta[g.status];
                const isCancelled = g.status === 'Cancelled';
                return (
                  <tr
                    key={g.id}
                    className={
                      isCancelled
                        ? 'opacity-60'
                        : 'hover:bg-[#FFFBF2]/70 dark:hover:bg-amber-500/5'
                    }
                  >
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#181512] dark:text-[#FAF6F3]">{g.fullName}</p>
                      <p className="text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                        {g.titleOrOrganization}
                      </p>
                      {(g.email || g.phoneNumber) && (
                        <p className="mt-0.5 text-[11px] text-[#7A7068] dark:text-[#9C9289]">
                          {[g.phoneNumber, g.email].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                        <Crown className="h-3 w-3" aria-hidden="true" />
                        {g.seatLabel}
                      </span>
                      <p className="mt-1 flex items-center gap-1 font-mono text-xs font-semibold text-[#5C534D] dark:text-[#C7BEB6]">
                        <Ticket className="h-3 w-3 text-[#F36F21]" aria-hidden="true" />
                        {g.ticketCode}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {g.checkInTime && (
                        <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                          Vào: {formatDateTime(g.checkInTime)}
                          {g.verifiedByName ? ` (${g.verifiedByName})` : ''}
                        </p>
                      )}
                    </td>
                    <td className="max-w-[220px] px-4 py-3 text-xs text-[#5C534D] dark:text-[#C7BEB6]">
                      {g.receptionNote || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <a
                          href={`/vip-ticket/${encodeURIComponent(g.ticketCode)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          Xem Thiệp
                        </a>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleCopyLink(g)}
                        >
                          {copiedId === g.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                              Đã sao chép
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Sao chép liên kết
                            </>
                          )}
                        </Button>
                        {!isCancelled && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditModal(g)}
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Sửa
                          </Button>
                        )}
                        {g.status === 'Invited' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-400"
                            onClick={() => setCancelTarget(g)}
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            Hủy mời
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {/* Create / Edit VIP Guest Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#11100E]/65 p-4"
          onClick={() => {
            if (!saving) setModalOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label={editing ? 'Chỉnh sửa Khách VIP' : 'Tạo Thiệp mời Khách VIP'}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-[#2B2623] dark:bg-[#1B1917]"
          >
            <div className="flex items-center justify-between border-b border-[#EFEAE4] pb-3 dark:border-[#2B2623]">
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
                <Crown className="h-5 w-5 text-amber-500" aria-hidden="true" />
                {editing ? 'Chỉnh sửa Thiệp mời VIP' : 'Tạo Thiệp mời Khách VIP'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Đóng"
                className="cursor-pointer rounded-lg p-1 text-[#7A7068] hover:bg-[#F3EFEA] dark:text-[#9C9289] dark:hover:bg-[#221F1C]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Họ và tên Đại biểu / Khách VIP *
              </label>
              <input
                type="text"
                required
                maxLength={150}
                placeholder="VD: PGS.TS. Phạm Văn Hồng"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Chức danh / Đơn vị công tác *
              </label>
              <input
                type="text"
                required
                maxLength={200}
                placeholder="VD: Giám đốc Nhân sự FPT Software"
                value={form.titleOrOrganization}
                onChange={(e) => setForm({ ...form, titleOrOrganization: e.target.value })}
                className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Số ghế / Khu Đại biểu *
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  placeholder="VIP-A01"
                  value={form.seatLabel}
                  onChange={(e) => setForm({ ...form, seatLabel: e.target.value })}
                  className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 font-mono text-sm font-semibold text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  maxLength={30}
                  placeholder="0901234567"
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Email nhận Thiệp mời (không bắt buộc)
              </label>
              <input
                type="email"
                maxLength={150}
                placeholder="daibieu@doitac.vn"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#3F3832] dark:text-[#D5CCC4]">
                Ghi chú đón tiếp Lễ tân tại cổng
              </label>
              <textarea
                rows={2}
                maxLength={300}
                placeholder="VD: Đón tại sảnh GD1, dẫn lên hàng ghế Đại biểu 1..."
                value={form.receptionNote}
                onChange={(e) => setForm({ ...form, receptionNote: e.target.value })}
                className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-sm text-[#181512] dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setModalOpen(false)}
              >
                Đóng
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-amber-600 text-white hover:bg-amber-700"
              >
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Phát hành Thiệp mời VIP'}
              </Button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Xác nhận hủy Thiệp mời VIP"
        description={
          cancelTarget ? (
            <>
              Bạn có chắc chắn muốn hủy Thiệp mời VIP <strong>{cancelTarget.ticketCode}</strong> của Đại biểu{' '}
              <strong>{cancelTarget.fullName}</strong>? Ghế <strong>{cancelTarget.seatLabel}</strong> sẽ được giải phóng.
            </>
          ) : null
        }
        confirmLabel="Xác nhận hủy mời"
        confirmVariant="danger"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
