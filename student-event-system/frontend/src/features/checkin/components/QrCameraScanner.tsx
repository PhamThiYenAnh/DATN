import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface QrCameraScannerProps {
  onScan: (decodedText: string) => void;
  cooldownMs?: number;
}

export function QrCameraScanner({ onScan, cooldownMs = 2500 }: QrCameraScannerProps) {
  const reactId = useId().replace(/:/g, '');
  const regionId = `qr-reader-${reactId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ text: string; time: number }>({ text: '', time: 0 });
  const [active, setActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  async function stopCamera() {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors on unmount
      }
      scannerRef.current = null;
    }
    setActive(false);
  }

  async function startCamera() {
    setCameraError(null);
    try {
      const scanner = new Html5Qrcode(regionId);
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          const now = Date.now();
          if (
            decodedText === lastScanRef.current.text &&
            now - lastScanRef.current.time < cooldownMs
          ) {
            return;
          }
          lastScanRef.current = { text: decodedText, time: now };
          onScan(decodedText);
        },
        () => {}
      );
      setActive(true);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Không mở được camera: ${err.message}. Hãy cấp quyền Camera hoặc nhập mã thủ công.`
          : 'Không thể khởi động camera. Vui lòng nhập mã thủ công bên dưới.'
      );
      setActive(false);
    }
  }

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#7A7068] dark:text-[#9C9289]">
          Quét mã QR bằng Camera
        </span>
        {active ? (
          <Button type="button" variant="outline" size="sm" onClick={stopCamera}>
            <CameraOff className="h-4 w-4" />
            Tắt Camera
          </Button>
        ) : (
          <Button type="button" size="sm" onClick={startCamera}>
            <Camera className="h-4 w-4" />
            Bật Camera quét QR
          </Button>
        )}
      </div>

      <div
        id={regionId}
        className="min-h-[48px] w-full overflow-hidden rounded-2xl border border-dashed border-[#E2DAD1] bg-[#181512]/5 dark:bg-[#211E1B] dark:border-[#38322D]"
      />

      {cameraError && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {cameraError}
        </p>
      )}
    </div>
  );
}
