import { FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, QrCode, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { eventsApi } from '@/features/events/api';
import { EventSummary } from '@/features/events/types';
import { checkInApi } from '@/features/checkin/api';
import {
  CheckInActionResult,
  DynamicQrCheckType,
  EventAttendanceSummary,
} from '@/features/checkin/types';
import { QrCameraScanner } from '@/features/checkin/components/QrCameraScanner';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function OrganizerScanTicketPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [checkType, setCheckType] = useState<DynamicQrCheckType>('CheckIn');
  const [ticketOrMssv, setTicketOrMssv] = useState('');
  const [mode, setMode] = useState<'ticket' | 'mssv'>('ticket');
  const [lastResult, setLastResult] = useState<CheckInActionResult | null>(null);
  const [attendance, setAttendance] = useState<EventAttendanceSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    eventsApi
      .getMyEvents()
      .then((list) => {
        setEvents(list);
        const approved = list.find((e) => e.status === 'Approved') ?? list[0];
        if (approved) setSelectedEventId(approved.id);
      })
      .catch(() => {});
  }, []);

  const loadAttendance = useCallback(async (evId: string) => {
    if (!evId) return;
    try {
      setAttendance(await checkInApi.getAttendance(evId));
    } catch {
      // Ignore transient error
    }
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      void loadAttendance(selectedEventId);
    }
  }, [selectedEventId, loadAttendance]);

  async function processScan(ticketCode?: string, studentCode?: string) {
    setSubmitting(true);
    try {
      const res = await checkInApi.scanTicket({
        eventId: selectedEventId || undefined,
        ticketCode: ticketCode || undefined,
        studentCode: studentCode || undefined,
        checkType,
      });
      setLastResult(res);
      toast.success(`Đã ${checkType} cho ${res.studentName} (${res.studentCode || 'SV'})`);
      setTicketOrMssv('');
      if (selectedEventId) await loadAttendance(selectedEventId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Điểm danh thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCameraDecoded(code: string) {
    void processScan(code, undefined);
  }

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ticketOrMssv.trim()) return;
    if (mode === 'ticket') {
      void processScan(ticketOrMssv.trim(), undefined);
    } else {
      void processScan(undefined, ticketOrMssv.trim());
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Quét QR Vé & Điểm danh Thủ công (BTC)</h1>
        <p className="text-sm text-slate-500">
          Dùng camera quét mã QR vé trên điện thoại sinh viên hoặc nhập nhanh MSSV.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Chọn sự kiện</label>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Loại điểm danh</label>
              <select
                value={checkType}
                onChange={(e) => setCheckType(e.target.value as DynamicQrCheckType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="CheckIn">Check-in</option>
                <option value="CheckOut">Check-out</option>
              </select>
            </div>
          </div>

          <QrCameraScanner onScan={handleCameraDecoded} />

          <form onSubmit={handleManualSubmit} className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setMode('ticket')}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  mode === 'ticket' ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <QrCode className="mr-1 inline h-3.5 w-3.5" /> Nhập mã vé
              </button>
              <button
                type="button"
                onClick={() => setMode('mssv')}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  mode === 'mssv' ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <UserCheck className="mr-1 inline h-3.5 w-3.5" /> Điểm danh bằng MSSV
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={ticketOrMssv}
                onChange={(e) => setTicketOrMssv(e.target.value)}
                placeholder={mode === 'ticket' ? 'VD: EVT-261219-A1B2C3' : 'VD: SV20240001'}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <Button type="submit" disabled={submitting}>
                Xác nhận
              </Button>
            </div>
          </form>

          {lastResult && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">
                  {lastResult.studentName} ({lastResult.studentCode || 'SV'}) — {lastResult.actionPerformed}
                </p>
                <p className="text-xs">
                  Trạng thái đăng ký: <strong>{lastResult.registrationStatus}</strong> · Lúc{' '}
                  {formatDateTime(lastResult.checkOutTime || lastResult.checkInTime)}
                </p>
              </div>
            </div>
          )}
        </Card>

        {/* Live Attendance Roster */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Trạng thái điểm danh</h2>
            {attendance && (
              <div className="flex gap-1.5 text-xs">
                <Badge tone="neutral">Chưa đến: {attendance.notArrivedCount}</Badge>
                <Badge tone="warning">Đã vào: {attendance.checkedInOnlyCount}</Badge>
                <Badge tone="success">Xong: {attendance.completedCount}</Badge>
              </div>
            )}
          </div>

          <div className="max-h-[420px] space-y-2 overflow-y-auto">
            {!attendance || attendance.items.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                Chưa có danh sách sinh viên đủ điều kiện điểm danh.
              </p>
            ) : (
              attendance.items.map((item) => (
                <div
                  key={item.registrationId}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {item.fullName}{' '}
                      <span className="font-mono text-xs text-slate-500">({item.studentCode})</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.checkInTime ? `In: ${formatDateTime(item.checkInTime)}` : 'Chưa Check-in'}
                      {item.checkOutTime ? ` · Out: ${formatDateTime(item.checkOutTime)}` : ''}
                    </p>
                  </div>
                  <Badge
                    tone={
                      item.attendanceStage === 'Hoàn thành'
                        ? 'success'
                        : item.attendanceStage === 'Đã Check-in'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {item.attendanceStage}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
