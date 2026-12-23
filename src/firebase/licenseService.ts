import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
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

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  bankName: 'BSI (Bank Syariah Indonesia)',
  accountNumber: '7345927586',
  accountHolder: 'Admin Jejak Juz 30',
  priceIdr: 20000,
  whatsapp: '',
};

export async function fetchPaymentSettings(): Promise<PaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'payment'));
    if (!snap.exists()) return DEFAULT_PAYMENT_SETTINGS;
    const data = snap.data() as PaymentSettings;
    const acct = data.accountNumber?.trim();
    return {
      ...DEFAULT_PAYMENT_SETTINGS,
      ...data,
      accountNumber:
        !acct || /belum diatur/i.test(acct) ? DEFAULT_PAYMENT_SETTINGS.accountNumber : acct,
    };
  } catch (error) {
    console.warn('Could not read payment settings:', error);
    return DEFAULT_PAYMENT_SETTINGS;
  }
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
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitPaymentOrder(input: {
  buyerName: string;
  buyerContact: string;
  transferRef: string;
}): Promise<string> {
  const orderId = generateOrderId();
  const path = `orders/${orderId}`;
  try {
    await setDoc(doc(db, 'orders', orderId), {
      buyerName: input.buyerName.trim().slice(0, 80),
      buyerContact: input.buyerContact.trim().slice(0, 40),
      transferRef: input.transferRef.trim().slice(0, 120),
      amount: 20000,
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

export async function createManualLicense(buyerName: string): Promise<string> {
  const code = generateLicenseCode();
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
            message: 'Kode terverifikasi untuk perangkat ini. Selamat bermain!',
          };
        }
        return {
          ok: false,
          message: `Kode sudah terpakai di perangkat lain (${data.boundDeviceLabel || 'HP lain'}) dan tidak dapat dipindahkan.`,
        };
      }
      // First-time atomic lock to THIS device!
      tx.update(ref, {
        status: 'bound',
        boundDeviceId: deviceId,
        boundDeviceLabel: deviceLabel,
        redeemedAt: serverTimestamp(),
      });
      return {
        ok: true,
        code,
        message: 'Berhasil! Kode kini terkunci khusus untuk HP/perangkat ini.',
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
