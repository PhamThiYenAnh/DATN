import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Alert, Button, Typography } from 'antd';
import { CameraOutlined, StopOutlined } from '@ant-design/icons';

const { Text } = Typography;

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
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Text type="secondary" className="text-xs font-semibold uppercase tracking-wide">
          Quét mã QR bằng Camera
        </Text>
        {active ? (
          <Button
            size="small"
            danger
            icon={<StopOutlined aria-hidden="true" />}
            onClick={() => void stopCamera()}
          >
            Tắt Camera
          </Button>
        ) : (
          <Button
            size="small"
            type="default"
            icon={<CameraOutlined aria-hidden="true" />}
            onClick={() => void startCamera()}
          >
            Bật Camera quét QR
          </Button>
        )}
      </div>

      <div
        id={regionId}
        className="min-h-[48px] w-full overflow-hidden rounded-lg border border-dashed border-gray-300 bg-gray-50 dark:border-[#282D37] dark:bg-[#1E222B]"
      />

      {cameraError && <Alert type="warning" showIcon message={cameraError} />}
    </div>
  );
}
