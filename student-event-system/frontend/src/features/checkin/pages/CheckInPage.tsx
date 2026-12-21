import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  QrCode,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EventLocationMap, StudentMapPosition } from '@/components/ui/EventLocationMap';
import { checkInApi } from '@/features/checkin/api';
import { CheckInActionResult } from '@/features/checkin/types';
import { QrCameraScanner } from '@/features/checkin/components/QrCameraScanner';
import { eventsApi } from '@/features/events/api';
import { EventDetail } from '@/features/events/types';
import { registrationsApi } from '@/features/registrations/api';
import { toast } from '@/store/toastStore';
import { getDeviceFingerprintHash } from '@/utils/deviceFingerprint';
import { formatDateTime } from '@/utils/formatDate';
import { DEFAULT_CAMPUS_COORDS } from '@/utils/geo';
import { getCheckTypeLabel, getRegistrationStatusLabel } from '@/utils/labels';

interface ReferenceEventOption {
  id: string;
  title: string;
  isRegistered: boolean;
}

export function CheckInPage() {
  const [searchParams] = useSearchParams();
  const initialEventId = searchParams.get('eventId') ?? '';

  const [qrToken, setQrToken] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckInActionResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Reference event for visual GPS map verification
  const [refOptions, setRefOptions] = useState<ReferenceEventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>(initialEventId);
  const [selectedEventDetail, setSelectedEventDetail] = useState<EventDetail | null>(null);

  useEffect(() => {
    if (initialEventId) {
      setSelectedEventId(initialEventId);
    }
  }, [initialEventId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      registrationsApi.getMyRegistrations().catch(() => []),
      eventsApi.list({ status: 'Approved', pageSize: 15 }).catch(() => ({ items: [] })),
    ]).then(([regs, evRes]) => {
      if (!active) return;
      const optionMap = new Map<string, ReferenceEventOption>();

      regs
        .filter((r) => r.status === 'Confirmed' || r.status === 'Attended')
        .forEach((r) => {
          if (!optionMap.has(r.eventId)) {
            optionMap.set(r.eventId, {
              id: r.eventId,
              title: r.eventTitle,
              isRegistered: true,
            });
          }
        });

      evRes.items.forEach((ev) => {
        if (!optionMap.has(ev.id)) {
          optionMap.set(ev.id, {
            id: ev.id,
            title: ev.title,
            isRegistered: false,
          });
        }
      });

      const list = Array.from(optionMap.values());
      setRefOptions(list);
      if (initialEventId && optionMap.has(initialEventId)) {
        setSelectedEventId(initialEventId);
      } else if (list.length > 0 && !initialEventId) {
        setSelectedEventId((prev) => prev || list[0].id);
      }
    });

    return () => {
      active = false;
    };
  }, [initialEventId]);

  useEffect(() => {
    if (!selectedEventId) {
      setSelectedEventDetail(null);
      return;
    }
    let active = true;
    eventsApi
      .getById(selectedEventId)
      .then((detail) => {
        if (active) setSelectedEventDetail(detail);
      })
      .catch(() => {
        if (active) setSelectedEventDetail(null);
      });
    return () => {
      active = false;
    };
  }, [selectedEventId]);

  const captureLocation = useCallback(() => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
      },
      () => {
        setGpsError('Chưa lấy được tọa độ GPS. Vui lòng cấp quyền vị trí cho trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  useEffect(() => {
    captureLocation();
  }, [captureLocation]);

  const venueLat = selectedEventDetail?.latitude ?? DEFAULT_CAMPUS_COORDS.lat;
  const venueLng = selectedEventDetail?.longitude ?? DEFAULT_CAMPUS_COORDS.lng;
  const venueRadius = selectedEventDetail?.checkInRadiusMeters ?? 150;
  const venueName = selectedEventDetail?.locationName ?? DEFAULT_CAMPUS_COORDS.label;

  const studentMapPos = useMemo<StudentMapPosition | null>(() => {
    if (!coords) return null;
    return {
      lat: coords.lat,
      lng: coords.lng,
      accuracy: coords.accuracy,
      label: 'Vị trí GPS của bạn',
    };
  }, [coords]);

  async function submitToken(tokenValue: string) {
    if (!tokenValue.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const deviceFingerprintHash = await getDeviceFingerprintHash();
      const res = await checkInApi.scanDynamic({
        qrToken: tokenValue.trim(),
        latitude: coords?.lat,
        longitude: coords?.lng,
        deviceFingerprintHash,
        gpsAccuracyMeters: coords?.accuracy,
      });
      setResult(res);
      setQrToken('');
      if (res.eventId) {
        setSelectedEventId(res.eventId);
      }
      toast.success(
        `${getCheckTypeLabel(res.actionPerformed)} thành công sự kiện "${res.eventTitle}"!`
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
    <div className="mx-auto max-w-5xl space-y-4">
      {/* Cross-navigation banner distinguishing Hall QR scan vs Personal Ticket QR */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EFEAE4] bg-white px-4 py-3 text-xs text-[#3F3832] shadow-card dark:border-[#2B2623] dark:bg-[#1B1917] dark:text-[#D5CCC4]">
        <div className="flex items-start gap-2.5 sm:items-center">
          <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-[#F36F21] sm:mt-0" aria-hidden="true" />
          <p className="leading-relaxed">
            Trang này dùng để mở Camera <strong>quét mã QR động 30 giây</strong> chiếu trên màn hình hội trường. Nếu cổng sự kiện có Người Soát Vé, hãy mở{' '}
            <Link
              to="/student/registrations"
              className="font-bold text-[#E05A10] underline decoration-[#F36F21]/50 underline-offset-2 hover:text-[#B84308] dark:text-[#FF944D]"
            >
              Vé của tôi
            </Link>{' '}
            để đưa mã vé cá nhân.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: QR Scanner & Check-In Controls */}
      <Card className="space-y-4 lg:col-span-6">
        <div className="flex items-center gap-2.5 text-[#E05A10] dark:text-[#FF944D]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDEEE3] dark:bg-[#F36F21]/18">
            <QrCode className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#181512] dark:text-[#FAF6F3]">
              Quét QR Hội trường (+ GPS)
            </h1>
            <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
              Quét mã QR động 30 giây chiếu tại hội trường và xác thực vị trí GPS.
            </p>
          </div>
        </div>

        {/* GPS Status Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFEAE4] bg-[#FAF7F4] p-3 text-xs text-[#3F3832] dark:border-[#2B2623] dark:bg-[#211E1B] dark:text-[#C7BEB6]">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-[#F36F21] dark:text-[#FF944D]" aria-hidden="true" />
            {coords ? (
              <span>
                GPS sẵn sàng:{' '}
                <strong className="font-mono">
                  {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                </strong>
                {coords.accuracy != null && (
                  <span
                    className={
                      coords.accuracy > 250
                        ? ' ml-1.5 font-semibold text-rose-600 dark:text-rose-400'
                        : ' ml-1.5 text-emerald-700 dark:text-emerald-400'
                    }
                  >
                    (±{coords.accuracy}m)
                  </span>
                )}
              </span>
            ) : (
              <span>{gpsError || 'Đang xác định tọa độ GPS...'}</span>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={captureLocation}>
            Cập nhật GPS
          </Button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-[#FAD4B8] bg-[#FFF5EE] px-3 py-2 text-[11px] text-[#93360C] dark:border-[#F36F21]/30 dark:bg-[#F36F21]/12 dark:text-[#FFD0AD]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#F36F21] dark:text-[#FF944D]" aria-hidden="true" />
          <span>
            Bảo mật chống điểm danh hộ đang bật: mỗi thiết bị chỉ quét QR động cho 1 sinh viên trong cùng sự kiện.
          </span>
        </div>

        {/* Camera QR Scanner */}
        <QrCameraScanner onScan={(decoded) => void submitToken(decoded)} />

        {/* Manual fallback */}
        <form onSubmit={handleFormSubmit} className="space-y-3 border-t border-[#EFEAE4] pt-3 dark:border-[#2B2623]">
          <label className="block text-xs font-medium text-[#5C534D] dark:text-[#C7BEB6]">
            Hoặc nhập / dán chuỗi mã QR động thủ công:
          </label>
          <input
            type="text"
            required
            value={qrToken}
            onChange={(e) => setQrToken(e.target.value)}
            placeholder="Dán mã QR động từ màn hình chiếu..."
            className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2.5 text-sm text-[#181512] placeholder:text-[#8A8078] focus:border-[#F36F21] focus:outline-none dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
          />
          <Button type="submit" disabled={loading} className="w-full" size="lg">
            {loading ? 'Đang xác thực QR & GPS...' : 'Xác nhận Điểm danh'}
          </Button>
        </form>

        {result && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-bold">
                {getCheckTypeLabel(result.actionPerformed)} thành công!
              </p>
              <p className="text-xs">{result.eventTitle}</p>
              <p className="text-xs">
                Trạng thái: <strong>{getRegistrationStatusLabel(result.registrationStatus)}</strong> · Thời gian:{' '}
                {formatDateTime(result.checkOutTime || result.checkInTime)}
                {result.distanceMeters != null ? ` · Khoảng cách: ${result.distanceMeters}m` : ''}
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <p>{errorMsg}</p>
          </div>
        )}
      </Card>

      {/* Right: Visual GPS Radius & Live Position Comparison Map */}
      <Card className="space-y-4 lg:col-span-6">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#181512] dark:text-[#FAF6F3]">
            Bản đồ Đối chiếu Vùng Điểm danh GPS
          </h2>
          <p className="text-xs text-[#7A7068] dark:text-[#9C9289]">
            Hiển thị ghim hội trường, vòng tròn bán kính hợp lệ và vị trí GPS hiện tại của bạn theo thời gian thực.
          </p>
        </div>

        {refOptions.length > 0 && (
          <div>
            <label
              htmlFor="checkin-map-event"
              className="mb-1 block text-xs font-semibold text-[#5C534D] dark:text-[#C7BEB6]"
            >
              Sự kiện đối chiếu trên bản đồ:
            </label>
            <select
              id="checkin-map-event"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full rounded-xl border border-[#E2DAD1] bg-white px-3 py-2 text-xs font-medium text-[#181512] focus:border-[#F36F21] focus:outline-none dark:border-[#38322D] dark:bg-[#161412] dark:text-[#FAF6F3]"
            >
              {refOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.isRegistered ? '★ [Đã ĐK] ' : ''}
                  {opt.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <EventLocationMap
          latitude={venueLat}
          longitude={venueLng}
          radiusMeters={venueRadius}
          locationName={venueName}
          editable={false}
          studentPosition={studentMapPos}
          heightClass="h-[360px]"
        />
      </Card>
      </div>
    </div>
  );
}
