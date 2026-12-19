import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Maximize2, Minimize2, RefreshCw, Users } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { checkInApi } from '@/features/checkin/api';
import { DynamicQrCheckType, DynamicQrData } from '@/features/checkin/types';
import { toast } from '@/store/toastStore';

export function LiveDynamicQrPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [checkType, setCheckType] = useState<DynamicQrCheckType>('CheckIn');
  const [qrData, setQrData] = useState<DynamicQrData | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const fetchQr = useCallback(async () => {
    if (!eventId) return;
    try {
      const data = await checkInApi.getDynamicQr(eventId, checkType);
      setQrData(data);
      setSecondsLeft(data.expiresInSeconds);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không lấy được mã QR động.');
    } finally {
      setLoading(false);
    }
  }, [eventId, checkType]);

  useEffect(() => {
    void fetchQr();
  }, [fetchQr]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void fetchQr();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fetchQr]);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }

  if (loading && !qrData) return <Spinner label="Đang khởi tạo mã QR động..." />;
  if (!qrData) return <Card className="text-sm text-rose-600">Không tải được dữ liệu QR sự kiện.</Card>;

  const pct = Math.max(0, Math.min(100, (secondsLeft / qrData.windowSeconds) * 100));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge tone={checkType === 'CheckIn' ? 'success' : 'warning'}>
            Chế độ: {checkType === 'CheckIn' ? 'CHECK-IN ĐẦU GIỜ' : 'CHECK-OUT CUỐI GIỜ'}
          </Badge>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{qrData.eventTitle}</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant={checkType === 'CheckIn' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setCheckType('CheckIn')}
          >
            QR Check-in
          </Button>
          {qrData.requireCheckOut && (
            <Button
              variant={checkType === 'CheckOut' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setCheckType('CheckOut')}
            >
              QR Check-out
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={fetchQr}>
            <RefreshCw className="h-4 w-4" />
            Làm mới
          </Button>
          <Button variant="secondary" size="sm" onClick={toggleFullscreen}>
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
          </Button>
        </div>
      </div>

      <Card className="flex flex-col items-center space-y-6 py-8 text-center">
        <div className="rounded-3xl border-4 border-brand-100 bg-white p-6 shadow-lg">
          <QRCodeSVG value={qrData.qrToken} size={300} level="M" includeMargin />
        </div>

        <div className="w-full max-w-md space-y-2">
          <div className="flex items-center justify-between text-sm font-semibold">
            <span className="text-slate-600">Mã tự động đổi sau</span>
            <span className={secondsLeft <= 5 ? 'text-rose-600' : 'text-brand-700'}>
              {secondsLeft} giây
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-1000 ${
                secondsLeft <= 5 ? 'bg-rose-500' : 'bg-brand-600'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="grid w-full max-w-lg grid-cols-3 gap-3 pt-2">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Tổng đã xác nhận</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{qrData.totalConfirmed}</p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3">
            <p className="flex items-center justify-center gap-1 text-xs text-emerald-700">
              <Users className="h-3.5 w-3.5" /> Đã Check-in
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{qrData.checkedInCount}</p>
          </div>
          <div className="rounded-xl bg-brand-50 p-3">
            <p className="text-xs text-brand-700">Hoàn thành</p>
            <p className="mt-1 text-2xl font-bold text-brand-700">{qrData.completedCount}</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
