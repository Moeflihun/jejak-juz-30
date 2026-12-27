const DEVICE_ID_KEY = 'jejak_juz30_device_id_v1';
const SAVED_LICENSE_KEY = 'jejak_juz30_active_license_v1';
const SAVED_ORDER_KEY = 'jejak_juz30_pending_order_v1';

function generateRandomId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `DEV_${hex}`;
}

/**
 * Returns a persistent, unique identifier for this phone/browser.
 * Used to bind each Rp 20.000 activation code strictly to one device.
 */
export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,100}$/.test(existing)) {
      return existing;
    }
    const created = generateRandomId();
    localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return generateRandomId();
  }
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Perangkat Web';
  const ua = navigator.userAgent;
  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua)) browser = 'Safari';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';

  return `${os} · ${browser}`.slice(0, 60);
}

export function getStoredLicenseCode(): string | null {
  try {
    const c = localStorage.getItem(SAVED_LICENSE_KEY);
    return c && c.trim().length >= 8 ? c.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

export function setStoredLicenseCode(code: string | null): void {
  try {
    if (code) localStorage.setItem(SAVED_LICENSE_KEY, code.trim().toUpperCase());
    else localStorage.removeItem(SAVED_LICENSE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getStoredOrderId(): string | null {
  try {
    const o = localStorage.getItem(SAVED_ORDER_KEY);
    return o && o.trim().length >= 16 ? o.trim() : null;
  } catch {
    return null;
  }
}

export function setStoredOrderId(orderId: string | null): void {
  try {
    if (orderId) localStorage.setItem(SAVED_ORDER_KEY, orderId.trim());
    else localStorage.removeItem(SAVED_ORDER_KEY);
  } catch {
    // ignore storage errors
  }
}

const SAVED_ORDER_STATUS_KEY = 'jejak_juz30_order_status_v1';

export interface PendingOrderStatus {
  orderId: string;
  status: 'MENUNGGU_VERIFIKASI';
}

export function getPendingOrderStatus(): PendingOrderStatus | null {
  try {
    const raw = localStorage.getItem(SAVED_ORDER_STATUS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PendingOrderStatus>;
      if (
        typeof parsed.orderId === 'string' &&
        /^JUZ30-\d{8}-[A-Z0-9]{4}$/.test(parsed.orderId) &&
        parsed.status === 'MENUNGGU_VERIFIKASI'
      ) {
        return { orderId: parsed.orderId, status: 'MENUNGGU_VERIFIKASI' };
      }
    }
    const legacyId = getStoredOrderId();
    if (legacyId && /^JUZ30-\d{8}-[A-Z0-9]{4}$/.test(legacyId)) {
      return { orderId: legacyId, status: 'MENUNGGU_VERIFIKASI' };
    }
    return null;
  } catch {
    return null;
  }
}

export function setPendingOrderStatus(info: PendingOrderStatus | null): void {
  try {
    if (info) {
      // Strictly store only non-PII orderId and status (no buyer name or WA number)
      localStorage.setItem(
        SAVED_ORDER_STATUS_KEY,
        JSON.stringify({
          orderId: info.orderId.trim().toUpperCase(),
          status: 'MENUNGGU_VERIFIKASI',
        })
      );
      localStorage.setItem(SAVED_ORDER_KEY, info.orderId.trim().toUpperCase());
    } else {
      localStorage.removeItem(SAVED_ORDER_STATUS_KEY);
      localStorage.removeItem(SAVED_ORDER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function generateOrderId(): string {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `JUZ30-${yyyy}${mm}${dd}-${suffix}`;
}

export function generateLicenseCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (len: number) => {
    const arr = new Uint8Array(len);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => alphabet[b % alphabet.length]).join('');
  };
  return `JUZ30-${pick(4)}-${pick(4)}`;
}
