import { doc, getDoc, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { getDeviceId, getDeviceLabel } from '../utils/deviceId';

export const TRIAL_DURATION_MS = 24 * 60 * 60 * 1000; // 1 hari (24 jam)
const TRIAL_BACKUP_KEY = 'jejak_juz30_trial_start_ms_v1';

export type TrialPhase = 'loading' | 'none' | 'active' | 'expired';

export interface TrialState {
  status: TrialPhase;
  startedAtMs: number | null;
  expiresAtMs: number | null;
  remainingMs: number;
  serverOffsetMs: number; // serverNow - localNow
}

interface TrialDoc {
  deviceId: string;
  deviceLabel: string;
  startedAt?: Timestamp;
}

function getBackupStartMs(): number | null {
  try {
    const raw = localStorage.getItem(TRIAL_BACKUP_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 1_600_000_000_000 ? n : null;
  } catch {
    return null;
  }
}

function setBackupStartMs(ms: number): void {
  try {
    const existing = getBackupStartMs();
    // Never allow moving a recorded start timestamp forward
    if (existing !== null && ms > existing) return;
    localStorage.setItem(TRIAL_BACKUP_KEY, String(Math.floor(ms)));
  } catch {
    // ignore storage errors
  }
}

export async function fetchServerClockOffsetMs(): Promise<number> {
  try {
    const before = Date.now();
    const res = await fetch('/api/time', { cache: 'no-store' });
    if (!res.ok) return 0;
    const data = (await res.json()) as { nowMs?: number };
    const after = Date.now();
    if (typeof data.nowMs === 'number' && Number.isFinite(data.nowMs)) {
      const midLocal = (before + after) / 2;
      return data.nowMs - midLocal;
    }
    return 0;
  } catch {
    return 0;
  }
}

function buildStateFromStart(startedAtMs: number | null, serverOffsetMs: number): TrialState {
  if (startedAtMs === null) {
    return {
      status: 'none',
      startedAtMs: null,
      expiresAtMs: null,
      remainingMs: 0,
      serverOffsetMs,
    };
  }
  const nowMs = Date.now() + serverOffsetMs;
  const expiresAtMs = startedAtMs + TRIAL_DURATION_MS;
  const remainingMs = Math.max(0, expiresAtMs - nowMs);
  return {
    status: remainingMs > 0 ? 'active' : 'expired',
    startedAtMs,
    expiresAtMs,
    remainingMs,
    serverOffsetMs,
  };
}

/**
 * Checks whether this device has never used its 1-day trial, is currently in trial,
 * or has expired (anchored strictly to Firestore server timestamp + server /api/time).
 */
export async function checkDeviceTrialStatus(): Promise<TrialState> {
  const deviceId = getDeviceId();
  const offset = await fetchServerClockOffsetMs();
  const backup = getBackupStartMs();

  try {
    const snap = await getDoc(doc(db, 'trials', deviceId));
    if (snap.exists()) {
      const data = snap.data() as TrialDoc;
      const serverStart = data.startedAt?.toMillis?.() ?? backup;
      if (serverStart !== null) {
        // Use the earliest timestamp if both exist to prevent any tampering
        const resolved = backup !== null ? Math.min(serverStart, backup) : serverStart;
        setBackupStartMs(resolved);
        return buildStateFromStart(resolved, offset);
      }
    }
    // No Firestore record yet; honor local backup if player already started earlier offline
    return buildStateFromStart(backup, offset);
  } catch (err) {
    console.warn('Could not read trial status:', err);
    return buildStateFromStart(backup, offset);
  }
}

/**
 * Starts the one-time immutable 24-hour free trial for THIS device.
 * If already started before, returns the existing status without resetting!
 */
export async function startDeviceFreeTrial(): Promise<TrialState> {
  const deviceId = getDeviceId();
  const deviceLabel = getDeviceLabel();
  const ref = doc(db, 'trials', deviceId);
  const offset = await fetchServerClockOffsetMs();
  const backup = getBackupStartMs();

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const data = existingSnap.data() as TrialDoc;
      const started = data.startedAt?.toMillis?.() ?? backup ?? Date.now() + offset;
      setBackupStartMs(started);
      return buildStateFromStart(started, offset);
    }

    if (backup !== null) {
      return buildStateFromStart(backup, offset);
    }

    await setDoc(ref, {
      deviceId,
      deviceLabel,
      startedAt: serverTimestamp(),
    });

    const createdSnap = await getDoc(ref);
    const createdData = createdSnap.exists() ? (createdSnap.data() as TrialDoc) : null;
    const startedMs = createdData?.startedAt?.toMillis?.() ?? Date.now() + offset;
    setBackupStartMs(startedMs);
    return buildStateFromStart(startedMs, offset);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
      handleFirestoreError(error, OperationType.CREATE, `trials/${deviceId}`);
    }
    // Fallback if offline: still start locally using current server-offset timestamp
    const fallbackStart = backup ?? Date.now() + offset;
    setBackupStartMs(fallbackStart);
    return buildStateFromStart(fallbackStart, offset);
  }
}

export function formatTrialRemaining(remainingMs: number): string {
  if (remainingMs <= 0) return 'Habis';
  const totalSec = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}j ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}d`;
  return `${secs}d`;
}
