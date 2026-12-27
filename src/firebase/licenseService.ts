import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import {
  generateLicenseCode,
  generateOrderId,
  getDeviceId,
  getDeviceLabel,
} from '../utils/deviceId';

export interface PaymentSettings {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  priceIdr: number;
  whatsapp: string;
  waTemplate?: string;
  updatedAt?: Timestamp;
}

export interface PaymentOrder {
  id: string;
  buyerName: string;
  buyerContact: string;
  transferRef: string;
  amount: number;
  deviceId: string;
  deviceLabel: string;
  status: 'pending' | 'approved' | 'rejected';
  licenseCode: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LicenseRecord {
  code: string;
  status: 'unused' | 'bound' | 'revoked';
  boundDeviceId: string;
  boundDeviceLabel: string;
  orderId: string;
  buyerName: string;
  createdAt?: Timestamp;
  redeemedAt?: Timestamp;
}

export const DEFAULT_WA_TEMPLATE = [
  "Assalamu'alaikum Admin Jejak Juz 30,",
  'Saya ingin konfirmasi pembayaran:',
  '• Order ID: {orderId}',
  '• Nominal: {nominal} ({bank})',
  '• Nama Lengkap: {nama}',
  '• No. WhatsApp: {wa}',
  '• Catatan/Bukti Transfer: {catatan}',
  '',
  'Mohon verifikasi & kirimkan kode aktivasi. Terima kasih.',
].join('\n');

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  bankName: 'BSI (Bank Syariah Indonesia)',
  accountNumber: '7345927586',
  accountHolder: 'Admin Jejak Juz 30',
  priceIdr: 20000,
  whatsapp: '',
  waTemplate: DEFAULT_WA_TEMPLATE,
};

function mergePaymentSettings(raw: Partial<PaymentSettings> | undefined): PaymentSettings {
  if (!raw) return DEFAULT_PAYMENT_SETTINGS;
  const acct = raw.accountNumber?.trim();
  return {
    ...DEFAULT_PAYMENT_SETTINGS,
    ...raw,
    accountNumber:
      !acct || /belum diatur/i.test(acct) ? DEFAULT_PAYMENT_SETTINGS.accountNumber : acct,
    waTemplate:
      typeof raw.waTemplate === 'string' && raw.waTemplate.trim().length > 0
        ? raw.waTemplate
        : DEFAULT_WA_TEMPLATE,
  };
}

export async function fetchPaymentSettings(): Promise<PaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'payment'));
    if (!snap.exists()) return DEFAULT_PAYMENT_SETTINGS;
    return mergePaymentSettings(snap.data() as Partial<PaymentSettings>);
  } catch (error) {
    console.warn('Could not read payment settings:', error);
    return DEFAULT_PAYMENT_SETTINGS;
  }
}

export function subscribePaymentSettings(
  onData: (settings: PaymentSettings) => void,
  onStatus?: (status: 'live' | 'local') => void
): () => void {
  return onSnapshot(
    doc(db, 'appSettings', 'payment'),
    (snap) => {
      onData(
        snap.exists()
          ? mergePaymentSettings(snap.data() as Partial<PaymentSettings>)
          : DEFAULT_PAYMENT_SETTINGS
      );
      onStatus?.('live');
    },
    (err) => {
      console.warn('Live payment settings listener fallback:', err);
      onData(DEFAULT_PAYMENT_SETTINGS);
      onStatus?.('local');
    }
  );
}

export async function savePaymentSettings(settings: Omit<PaymentSettings, 'updatedAt'>): Promise<void> {
  const path = 'appSettings/payment';
  try {
    await setDoc(doc(db, 'appSettings', 'payment'), {
      bankName: settings.bankName.trim().slice(0, 60),
      accountNumber: settings.accountNumber.trim().slice(0, 40),
      accountHolder: settings.accountHolder.trim().slice(0, 80),
      priceIdr: Math.max(1000, Math.min(10_000_000, Math.round(settings.priceIdr))),
      whatsapp: settings.whatsapp.trim().slice(0, 24),
      waTemplate: (settings.waTemplate ?? DEFAULT_WA_TEMPLATE).trim().slice(0, 800),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitPaymentOrder(input: {
  orderId?: string;
  buyerName: string;
  buyerContact: string;
  transferRef: string;
  amount?: number;
}): Promise<string> {
  const orderId =
    input.orderId && /^JUZ30-\d{8}-[A-Z0-9]{4}$/.test(input.orderId.trim().toUpperCase())
      ? input.orderId.trim().toUpperCase()
      : generateOrderId();
  const safeAmount = Math.max(1000, Math.min(10_000_000, Math.round(input.amount ?? 20000)));
  const path = `orders/${orderId}`;
  try {
    await setDoc(doc(db, 'orders', orderId), {
      buyerName: input.buyerName.trim().slice(0, 80),
      buyerContact: input.buyerContact.trim().slice(0, 40),
      transferRef: input.transferRef.trim().slice(0, 120),
      amount: safeAmount,
      deviceId: getDeviceId(),
      deviceLabel: getDeviceLabel(),
      status: 'pending',
      licenseCode: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchOrderById(orderId: string): Promise<PaymentOrder | null> {
  const path = `orders/${orderId}`;
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<PaymentOrder, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listOrdersForAdmin(): Promise<PaymentOrder[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PaymentOrder, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeOrdersForAdmin(
  onData: (orders: PaymentOrder[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentOrder, 'id'>),
        }))
      );
    },
    (err) => {
      console.warn('Live orders listener error:', err);
      onError?.(err);
    }
  );
}

export async function listLicensesForAdmin(): Promise<LicenseRecord[]> {
  const path = 'licenses';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LicenseRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeLicensesForAdmin(
  onData: (licenses: LicenseRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'licenses'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as LicenseRecord));
    },
    (err) => {
      console.warn('Live licenses listener error:', err);
      onError?.(err);
    }
  );
}

export async function approveOrderAndIssueCode(order: PaymentOrder): Promise<string> {
  const code = generateLicenseCode();
  const batch = writeBatch(db);
  const licenseRef = doc(db, 'licenses', code);
  const orderRef = doc(db, 'orders', order.id);

  batch.set(licenseRef, {
    code,
    status: 'unused',
    boundDeviceId: '',
    boundDeviceLabel: '',
    orderId: order.id,
    buyerName: order.buyerName.slice(0, 80),
    createdAt: serverTimestamp(),
  });

  batch.update(orderRef, {
    status: 'approved',
    licenseCode: code,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}

export async function rejectOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrder(orderId: string): Promise<void> {
  const cleanId = orderId.trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    throw new Error('ID pesanan tidak valid.');
  }
  const path = `orders/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'orders', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createManualLicense(
  buyerName: string,
  customCode?: string
): Promise<string> {
  let code = generateLicenseCode();
  if (customCode && customCode.trim().length > 0) {
    const cleaned = customCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (cleaned.length < 8 || cleaned.length > 32 || !/^[A-Z0-9-]+$/.test(cleaned)) {
      throw new Error('Kode kustom harus 8–32 karakter (huruf besar A–Z, angka 0–9, atau tanda -).');
    }
    const existing = await getDoc(doc(db, 'licenses', cleaned));
    if (existing.exists()) {
      throw new Error(`Kode ${cleaned} sudah ada. Gunakan kode lain atau biarkan kosong untuk otomatis.`);
    }
    code = cleaned;
  }
  const path = `licenses/${code}`;
  try {
    await setDoc(doc(db, 'licenses', code), {
      code,
      status: 'unused',
      boundDeviceId: '',
      boundDeviceLabel: '',
      orderId: 'manual',
      buyerName: (buyerName.trim() || 'Pembeli Langsung').slice(0, 80),
      createdAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeLicense(code: string): Promise<void> {
  const path = `licenses/${code}`;
  try {
    await updateDoc(doc(db, 'licenses', code), {
      status: 'revoked',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRevokedLicense(code: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  if (!/^[A-Z0-9-]+$/.test(cleanCode) || cleanCode.length < 3 || cleanCode.length > 64) {
    throw new Error('Kode aktivasi tidak valid.');
  }
  const path = `licenses/${cleanCode}`;
  try {
    await deleteDoc(doc(db, 'licenses', cleanCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface RedeemResult {
  ok: boolean;
  code?: string;
  message: string;
}

/**
 * Atomically verifies and locks a license code to THIS device only.
 * Once bound to a phone's deviceId, no other phone can ever redeem it.
 */
export async function redeemLicenseForDevice(rawCode: string): Promise<RedeemResult> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (code.length < 8 || code.length > 32) {
    return { ok: false, message: 'Format kode tidak valid. Contoh: JUZ30-ABCD-1234' };
  }

  const deviceId = getDeviceId();
  const deviceLabel = getDeviceLabel();
  const ref = doc(db, 'licenses', code);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        return { ok: false, message: 'Kode aktivasi tidak ditemukan. Periksa kembali penulisan kode.' };
      }
      const data = snap.data() as LicenseRecord;
      if (data.status === 'revoked') {
        return { ok: false, message: 'Kode ini telah dinonaktifkan oleh admin.' };
      }
      if (data.status === 'bound') {
        if (data.boundDeviceId === deviceId) {
          return {
            ok: true,
            code,
            message: 'Kode terverifikasi untuk sesi perangkat ini. Selamat bermain!',
          };
        }
        return {
          ok: false,
          message:
            'Kode sudah terpakai pada akun/sesi lain. Jika ganti HP atau bersihkan cache, hubungi admin dengan menyertakan order_id.',
        };
      }
      // First-time atomic binding to THIS verified session/device
      tx.update(ref, {
        status: 'bound',
        boundDeviceId: deviceId,
        boundDeviceLabel: deviceLabel,
        redeemedAt: serverTimestamp(),
      });
      return {
        ok: true,
        code,
        message: 'Berhasil! Kode aktivasi telah terverifikasi pada akun/sesi ini.',
      };
    });
    return result;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
      return {
        ok: false,
        message: 'Kode tidak dapat digunakan (kemungkinan sudah terkunci di perangkat lain).',
      };
    }
    handleFirestoreError(error, OperationType.UPDATE, `licenses/${code}`);
  }
}

/**
 * Silent check on boot for an already-activated phone to ensure license wasn't revoked
 * or moved to another device.
 */
export async function verifyStoredLicense(code: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'licenses', code.trim().toUpperCase()));
    if (!snap.exists()) return false;
    const data = snap.data() as LicenseRecord;
    return data.status === 'bound' && data.boundDeviceId === getDeviceId();
  } catch {
    return false;
  }
}
