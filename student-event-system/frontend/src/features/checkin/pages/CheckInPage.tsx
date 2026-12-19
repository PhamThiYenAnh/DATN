import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, MapPin, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { checkInApi } from '@/features/checkin/api';
import { CheckInActionResult } from '@/features/checkin/types';
import { QrCameraScanner } from '@/features/checkin/components/QrCameraScanner';
import { toast } from '@/store/toastStore';
import { formatDateTime } from '@/utils/formatDate';

export function CheckInPage() {
  const [qrToken, setQrToken] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckInActionResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const captureLocation = useCallback(() => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setGpsError('Chưa lấy được tọa độ GPS. Hãy cấp quyền Vị trí (Location) cho trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  useEffect(() => {
    captureLocation();
  }, [captureLocation]);

  async function submitToken(tokenValue: string) {
    if (!tokenValue.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const res = await checkInApi.scanDynamic({
        qrToken: tokenValue.trim(),
        latitude: coords?.lat,
        longitude: coords?.lng,
      });
      setResult(res);
      setQrToken('');
      toast.success(
        `${res.actionPerformed === 'CheckIn' ? 'Check-in' : 'Check-out'} thành công sự kiện "${res.eventTitle}"!`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Điểm danh thất bại.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitToken(qrToken);
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Card className="space-y-4">
        <div className="flex items-center gap-2 text-brand-700">
          <QrCode className="h-6 w-6" />
          <h1 className="text-xl font-bold text-slate-900">Điểm danh QR động + GPS</h1>
        </div>
        <p className="text-sm text-slate-500">
          Quét mã QR động 30 giây chiếu trên màn hình hội trường. Hệ thống tự động xác thực tọa độ GPS trong bán kính cho phép.
        </p>

        {/* GPS Banner */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <MapPin className="h-4 w-4 shrink-0 text-brand-600" />
            {coords ? (
              <span>
                GPS sẵn sàng: <strong>{coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}</strong>
              </span>
            ) : (
              <span>{gpsError || 'Đang xác định tọa độ GPS...'}</span>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={captureLocation}>
            Cập nhật GPS
          </Button>
        </div>

        {/* Camera QR Scanner */}
        <QrCameraScanner onScan={(decoded) => void submitToken(decoded)} />

        {/* Manual fallback */}
        <form onSubmit={handleFormSubmit} className="space-y-3 border-t border-slate-100 pt-3">
          <label className="block text-xs font-medium text-slate-600">
            Hoặc dán chuỗi mã QR động (khi test trên máy tính không có camera):
          </label>
          <input
            type="text"
            required
            value={qrToken}
            onChange={(e) => setQrToken(e.target.value)}
            placeholder="Dán mã QR động từ màn hình chiếu..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
          />
          <Button type="submit" disabled={loading} className="w-full" size="lg">
            {loading ? 'Đang xác thực QR & GPS...' : 'Xác nhận Điểm danh'}
          </Button>
        </form>

        {result && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div className="space-y-0.5">
              <p className="font-bold">
                {result.actionPerformed === 'CheckIn' ? 'Check-in' : 'Check-out'} thành công!
              </p>
              <p className="text-xs">{result.eventTitle}</p>
              <p className="text-xs">
                Trạng thái: <strong>{result.registrationStatus}</strong> · Thời gian:{' '}
                {formatDateTime(result.checkOutTime || result.checkInTime)}
                {result.distanceMeters != null ? ` · Khoảng cách: ${result.distanceMeters}m` : ''}
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <p>{errorMsg}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
