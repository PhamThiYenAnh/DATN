const DEVICE_UUID_STORAGE_KEY = 'unievent_device_uuid_v1';

function getOrCreateDeviceUuid(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_UUID_STORAGE_KEY);
    if (existing && existing.length >= 16) {
      return existing;
    }

    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;

    window.localStorage.setItem(DEVICE_UUID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'ephemeral-device-context';
  }
}

function fallbackHexHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function getDeviceFingerprintHash(): Promise<string> {
  const uuid = getOrCreateDeviceUuid();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown-tz';
  const rawSignals = [
    uuid,
    `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}x${window.screen?.colorDepth ?? 0}`,
    tz,
    navigator.language || 'vi',
    navigator.platform || 'unknown-platform',
    String(navigator.hardwareConcurrency || 0),
  ].join('|');

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const data = new TextEncoder().encode(rawSignals);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback when crypto.subtle is blocked on non-HTTPS origin
    }
  }

  return `fp_${fallbackHexHash(rawSignals)}_${fallbackHexHash(uuid)}`;
}
