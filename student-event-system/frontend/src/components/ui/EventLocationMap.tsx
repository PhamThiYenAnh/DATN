import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { CheckCircle2, Crosshair, MapPin, Navigation, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { calculateHaversineMeters, DEFAULT_CAMPUS_COORDS } from '@/utils/geo';
import { toast } from '@/store/toastStore';
import { cn } from '@/utils/cn';

// Configure Leaflet default marker icon URLs cleanly for Vite production & dev bundles
const venueIcon = new L.Icon({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

export interface StudentMapPosition {
  lat: number;
  lng: number;
  accuracy?: number;
  label?: string;
}

interface EventLocationMapProps {
  latitude?: number | null;
  longitude?: number | null;
  radiusMeters?: number;
  locationName?: string;
  editable?: boolean;
  onLocationChange?: (lat: number, lng: number) => void;
  studentPosition?: StudentMapPosition | null;
  heightClass?: string;
  className?: string;
  showLocateButton?: boolean;
}

function MapViewportSync({
  center,
  studentPosition,
  editable,
  onLocationChange,
}: {
  center: [number, number];
  studentPosition?: StudentMapPosition | null;
  editable: boolean;
  onLocationChange?: (lat: number, lng: number) => void;
}) {
  const map = useMap();

  useMapEvents({
    click(e) {
      if (editable && onLocationChange) {
        onLocationChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    },
  });

  // Ensure Leaflet recalculates tile bounds inside modals/tabs
  useEffect(() => {
    const t1 = window.setTimeout(() => map.invalidateSize(), 120);
    const t2 = window.setTimeout(() => map.invalidateSize(), 400);
    const container = map.getContainer();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    if (observer && container) {
      observer.observe(container);
    }
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer?.disconnect();
    };
  }, [map]);

  // Smoothly keep venue and optional student marker in view
  useEffect(() => {
    if (studentPosition) {
      const bounds = L.latLngBounds([center, [studentPosition.lat, studentPosition.lng]]);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 17, animate: true });
    } else {
      map.setView(center, Math.max(map.getZoom(), 16), { animate: true });
    }
  }, [center[0], center[1], studentPosition?.lat, studentPosition?.lng, map]);

  return null;
}

export function EventLocationMap({
  latitude,
  longitude,
  radiusMeters = 150,
  locationName = 'Địa điểm sự kiện',
  editable = false,
  onLocationChange,
  studentPosition,
  heightClass = 'h-64',
  className,
  showLocateButton = editable,
}: EventLocationMapProps) {
  const [locating, setLocating] = useState(false);
  const markerRef = useRef<L.Marker | null>(null);

  const hasValidVenue =
    typeof latitude === 'number' &&
    !Number.isNaN(latitude) &&
    typeof longitude === 'number' &&
    !Number.isNaN(longitude);

  const effectiveCenter: [number, number] = hasValidVenue
    ? [latitude, longitude]
    : [DEFAULT_CAMPUS_COORDS.lat, DEFAULT_CAMPUS_COORDS.lng];

  const safeRadius = Math.max(10, Math.min(5000, Number(radiusMeters) || 150));

  const distanceInfo = useMemo(() => {
    if (!hasValidVenue || !studentPosition) return null;
    const distance = calculateHaversineMeters(
      effectiveCenter[0],
      effectiveCenter[1],
      studentPosition.lat,
      studentPosition.lng
    );
    return {
      distance,
      isWithin: distance <= safeRadius,
    };
  }, [hasValidVenue, effectiveCenter, studentPosition, safeRadius]);

  function handleLocateCurrentGps() {
    if (!navigator.geolocation) {
      toast.error('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        onLocationChange?.(nextLat, nextLng);
        toast.success(`Đã cập nhật tọa độ GPS hiện tại (${nextLat}, ${nextLng}).`);
        setLocating(false);
      },
      (err) => {
        const message =
          err.code === err.PERMISSION_DENIED
            ? 'Bạn đã từ chối quyền truy cập vị trí GPS.'
            : err.code === err.TIMEOUT
              ? 'Hết thời gian chờ lấy tọa độ GPS.'
              : 'Không thể xác định vị trí GPS hiện tại.';
        toast.error(message);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className={cn('space-y-2.5', className)}>
      {/* Top Info & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-[#5C534D] dark:text-[#C7BEB6]">
          <span className="inline-flex items-center gap-1 font-semibold text-[#181512] dark:text-[#FAF6F3]">
            <MapPin className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
            {editable ? 'Click lên bản đồ hoặc kéo ghim để chọn vị trí' : locationName}
          </span>
          <span className="rounded-md bg-brand-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
            Bán kính: {safeRadius}m
          </span>
        </div>

        {showLocateButton && editable && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={locating}
            onClick={handleLocateCurrentGps}
          >
            <Crosshair className="h-3.5 w-3.5" />
            {locating ? 'Đang định vị...' : 'Định vị GPS hiện tại'}
          </Button>
        )}
      </div>

      {/* Live Distance Comparison Banner when student position is shown */}
      {distanceInfo && studentPosition && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium',
            distanceInfo.isWithin
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300'
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            {distanceInfo.isWithin ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>
              {studentPosition.label ? `${studentPosition.label}: ` : 'Vị trí của bạn: '}
              cách hội trường <strong>{distanceInfo.distance}m</strong>{' '}
              {distanceInfo.isWithin
                ? `(Hợp lệ trong bán kính ${safeRadius}m)`
                : `(Vượt quá bán kính cho phép ${safeRadius}m)`}
            </span>
          </span>
          {studentPosition.accuracy != null && (
            <span className="font-mono text-[11px] opacity-80">±{studentPosition.accuracy}m</span>
          )}
        </div>
      )}

      {/* Isolated Stacking Context Map Container so Leaflet panes never overlap modals/headers */}
      <div
        className={cn(
          'relative z-0 isolate w-full overflow-hidden rounded-xl border border-[#EFEAE4] bg-[#F7F4F0] shadow-inner dark:border-[#2B2623] dark:bg-[#211E1B]',
          heightClass
        )}
      >
        <MapContainer
          center={effectiveCenter}
          zoom={16}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapViewportSync
            center={effectiveCenter}
            studentPosition={studentPosition}
            editable={editable}
            onLocationChange={onLocationChange}
          />

          {/* Event Venue Pin */}
          <Marker
            ref={markerRef}
            position={effectiveCenter}
            icon={venueIcon}
            draggable={editable}
            eventHandlers={
              editable
                ? {
                    dragend() {
                      const marker = markerRef.current;
                      if (marker && onLocationChange) {
                        const pos = marker.getLatLng();
                        onLocationChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
                      }
                    },
                  }
                : undefined
            }
          >
            <Popup>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-[#181512] dark:text-[#FAF6F3]">{locationName}</p>
                <p className="font-mono text-[11px] text-[#5C534D] dark:text-[#C7BEB6]">
                  {effectiveCenter[0].toFixed(6)}, {effectiveCenter[1].toFixed(6)}
                </p>
                <p className="font-semibold text-brand-700">
                  Vùng điểm danh hợp lệ: {safeRadius}m
                </p>
              </div>
            </Popup>
          </Marker>

          {/* GPS Valid Check-In Radius Circle */}
          <Circle
            center={effectiveCenter}
            radius={safeRadius}
            pathOptions={{
              color: distanceInfo && !distanceInfo.isWithin ? '#e11d48' : '#F36F21',
              fillColor: distanceInfo && !distanceInfo.isWithin ? '#fb7185' : '#ff8b42',
              fillOpacity: 0.18,
              weight: 2.2,
              dashArray: editable ? '6 4' : undefined,
            }}
          />

          {/* Optional Student Location Marker + Distance Line */}
          {studentPosition && (
            <>
              <Polyline
                positions={[effectiveCenter, [studentPosition.lat, studentPosition.lng]]}
                pathOptions={{
                  color: distanceInfo?.isWithin ? '#059669' : '#e11d48',
                  weight: 2,
                  dashArray: '5 6',
                }}
              />
              <CircleMarker
                center={[studentPosition.lat, studentPosition.lng]}
                radius={9}
                pathOptions={{
                  color: '#ffffff',
                  weight: 3,
                  fillColor: distanceInfo?.isWithin ? '#10b981' : '#e11d48',
                  fillOpacity: 1,
                }}
              >
                <Popup>
                  <div className="space-y-0.5 text-xs">
                    <p className="font-bold text-[#181512] dark:text-[#FAF6F3]">
                      {studentPosition.label || 'Vị trí sinh viên'}
                    </p>
                    <p className="font-mono text-[11px] text-[#5C534D] dark:text-[#C7BEB6]">
                      {studentPosition.lat.toFixed(6)}, {studentPosition.lng.toFixed(6)}
                    </p>
                    {distanceInfo && (
                      <p
                        className={
                          distanceInfo.isWithin
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-rose-700'
                        }
                      >
                        Cách hội trường: {distanceInfo.distance}m
                      </p>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            </>
          )}
        </MapContainer>
      </div>

      {/* Bottom Legend & Coordinate Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A7068] dark:text-[#9C9289]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border border-[#F36F21] bg-[#F36F21]/30" />
            Vòng tròn bán kính GPS ({safeRadius}m)
          </span>
          {studentPosition && (
            <span className="inline-flex items-center gap-1">
              <Navigation
                className={cn(
                  'h-3 w-3',
                  distanceInfo?.isWithin ? 'text-emerald-600' : 'text-rose-600'
                )}
              />
              Vị trí sinh viên
            </span>
          )}
        </div>
        <span className="font-mono">
          {effectiveCenter[0].toFixed(6)}, {effectiveCenter[1].toFixed(6)}
        </span>
      </div>
    </div>
  );
}
