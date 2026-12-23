import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  Check,
  Clock,
  Copy,
  CreditCard,
  KeyRound,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { db } from '../firebase/config';
import {
  DEFAULT_PAYMENT_SETTINGS,
  fetchPaymentSettings,
  redeemLicenseForDevice,
  submitPaymentOrder,
  type PaymentOrder,
  type PaymentSettings,
} from '../firebase/licenseService';
import {
  getDeviceLabel,
  getStoredOrderId,
  setStoredLicenseCode,
  setStoredOrderId,
} from '../utils/deviceId';

import type { TrialPhase } from '../firebase/trialService';

interface PaymentGateModalProps {
  trialStatus?: TrialPhase;
  startingTrial?: boolean;
  onStartTrial?: () => void;
  onUnlockedByLicense: (code: string) => void;
  onUnlockedByAdminCode: (token: string) => void;
  onSignInAdminGoogle: () => void;
  isGoogleAdmin: boolean;
  onOpenAdminPanel: () => void;
  onClose: () => void;
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export function PaymentGateModal({
  trialStatus = 'none',
  startingTrial = false,
  onStartTrial,
  onUnlockedByLicense,
  onUnlockedByAdminCode,
  onSignInAdminGoogle,
  isGoogleAdmin,
  onOpenAdminPanel,
  onClose,
}: PaymentGateModalProps) {
  const [tab, setTab] = useState<'code' | 'pay'>('code');
  const [settings, setSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [codeInput, setCodeInput] = useState('');
  const [codeStatus, setCodeStatus] = useState<{ kind: 'idle' | 'error' | 'ok'; text: string }>({
    kind: 'idle',
    text: '',
  });
  const [submitting, setSubmitting] = useState(false);

  // First-run admin setup check (only when ADMIN_ACCESS_CODE secret isn't configured yet)
  const [adminStatus, setAdminStatus] = useState<{ configured: boolean; loaded: boolean }>({
    configured: true,
    loaded: false,
  });
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupCode, setSetupCode] = useState('');

  // Order form & live pending order tracking
  const [buyerName, setBuyerName] = useState('');
  const [buyerContact, setBuyerContact] = useState('');
  const [transferRef, setTransferRef] = useState('');
  const [orderError, setOrderError] = useState('');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(() => getStoredOrderId());
  const [liveOrder, setLiveOrder] = useState<PaymentOrder | null>(null);
  const [copiedKey, setCopiedKey] = useState<'rek' | 'code' | null>(null);

  useEffect(() => {
    fetchPaymentSettings().then(setSettings);
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data: { configured?: boolean }) => {
        setAdminStatus({ configured: Boolean(data.configured), loaded: true });
      })
      .catch(() => setAdminStatus({ configured: true, loaded: true }));
  }, []);

  // Listen to this phone's own submitted order so player gets their code automatically when approved
  useEffect(() => {
    if (!activeOrderId) return;
    const unsub = onSnapshot(
      doc(db, 'orders', activeOrderId),
      (snap) => {
        if (snap.exists()) {
          const data = { id: snap.id, ...(snap.data() as Omit<PaymentOrder, 'id'>) };
          setLiveOrder(data);
          if (data.status === 'approved' && data.licenseCode) {
            setCodeInput(data.licenseCode);
          }
        }
      },
      () => {
        // ignore listener errors cleanly
      }
    );
    return unsub;
  }, [activeOrderId]);

  const copyText = (text: string, which: 'rek' | 'code') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(which);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleActivateCode = async (e?: React.FormEvent, overrideCode?: string) => {
    if (e) e.preventDefault();
    const raw = (overrideCode ?? codeInput).trim();
    if (!raw) {
      setCodeStatus({ kind: 'error', text: 'Masukkan kode aktivasi atau kode admin.' });
      return;
    }

    setSubmitting(true);
    setCodeStatus({ kind: 'idle', text: '' });

    try {
      // If it doesn't look like a buyer JUZ30- license code, check server-side Admin passcode first
      if (!/^JUZ30-/i.test(raw)) {
        const res = await fetch('/api/admin/verify-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: raw }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          token?: string;
          needsSetup?: boolean;
          error?: string;
        };
        if (json.ok && json.token) {
          setCodeStatus({ kind: 'ok', text: 'Akses Admin diterima! Selamat datang.' });
          setSubmitting(false);
          setTimeout(() => onUnlockedByAdminCode(json.token!), 350);
          return;
        }
        if (json.needsSetup) {
          setAdminStatus({ configured: false, loaded: true });
          setSetupOpen(true);
          setCodeStatus({
            kind: 'error',
            text: json.error || 'Kode admin belum diatur pada server.',
          });
          setSubmitting(false);
          return;
        }
        // Not a valid admin code — still fall through to Firestore license check in case admin created a custom code
        if (res.status === 401 || res.status === 429) {
          setCodeStatus({
            kind: 'error',
            text: json.error || 'Kode akses tidak valid. Gunakan kode JUZ30-XXXX-YYYY dari admin.',
          });
          setSubmitting(false);
          return;
        }
      }

      // Single-device Firestore atomic license claim
      const result = await redeemLicenseForDevice(raw);
      if (result.ok && result.code) {
        setStoredLicenseCode(result.code);
        setStoredOrderId(null);
        setCodeStatus({ kind: 'ok', text: result.message });
        setTimeout(() => onUnlockedByLicense(result.code!), 400);
      } else {
        setCodeStatus({ kind: 'error', text: result.message });
      }
    } catch {
      setCodeStatus({
        kind: 'error',
        text: 'Gagal memverifikasi kode. Pastikan koneksi internet aktif lalu coba lagi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFirstRunAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = setupCode.trim();
    if (cleaned.length < 6) {
      setCodeStatus({ kind: 'error', text: 'Kode admin minimal 6 karakter.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/setup-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const json = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (json.ok && json.token) {
        setAdminStatus({ configured: true, loaded: true });
        setSetupOpen(false);
        setCodeStatus({ kind: 'ok', text: 'Kode admin berhasil disimpan! Akses bebas aktif.' });
        setTimeout(() => onUnlockedByAdminCode(json.token!), 350);
      } else {
        setCodeStatus({ kind: 'error', text: json.error || 'Gagal menyimpan kode admin.' });
      }
    } catch {
      setCodeStatus({ kind: 'error', text: 'Koneksi ke server gagal.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError('');
    if (buyerName.trim().length < 2) {
      setOrderError('Nama lengkap wajib diisi.');
      return;
    }
    if (buyerContact.trim().length < 5) {
      setOrderError('Nomor WhatsApp wajib diisi agar admin dapat mengirim konfirmasi.');
      return;
    }
    setSubmitting(true);
    try {
      const orderId = await submitPaymentOrder({
        buyerName,
        buyerContact,
        transferRef,
      });
      setStoredOrderId(orderId);
      setActiveOrderId(orderId);
    } catch {
      setOrderError('Gagal mengirim konfirmasi pembayaran. Coba beberapa saat lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const waHref = (() => {
    const cleanPhone = settings.whatsapp.replace(/\D/g, '');
    if (!cleanPhone) return null;
    const phone = cleanPhone.startsWith('0') ? `62${cleanPhone.slice(1)}` : cleanPhone;
    const text = encodeURIComponent(
      `Assalamu'alaikum Admin Jejak Juz 30, saya sudah transfer ${formatRupiah(
        settings.priceIdr
      )} ke BSI.\nNama: ${liveOrder?.buyerName ?? buyerName}\nID Pesanan: ${
        activeOrderId ?? ''
      }\nMohon verifikasi untuk kode aktivasi HP saya.`
    );
    return `https://wa.me/${phone}?text=${text}`;
  })();

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070b14]/88 p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#d9a441]/55 bg-[#121a2d] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#d9a441]/25 bg-[#0e1525] px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#fde68a]">
              Aktivasi Akses Jejak Juz 30
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#cbd5e1]">
              <Smartphone className="h-3.5 w-3.5 text-[#10b981]" />
              <span>1 kode hanya berlaku untuk 1 HP ({getDeviceLabel()})</span>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#cbd5e1] hover:border-[#f5c451]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex gap-1 border-b border-white/10 bg-[#0b1120] p-2">
          <button
            onClick={() => setTab('code')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
              tab === 'code'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Masukkan Kode</span>
          </button>
          <button
            onClick={() => setTab('pay')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
              tab === 'pay'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Bayar {formatRupiah(settings.priceIdr)} (BSI)</span>
          </button>
        </div>

        {/* Body */}
        <div className="scroll-gold flex-1 overflow-y-auto px-5 py-5">
          {/* Trial banner: offer 1-day free trial if unused, or explain auto-lock if expired */}
          {trialStatus === 'none' && onStartTrial && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10b981]/50 bg-[#06322b]/85 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#a7f3d0]">Belum yakin? Coba Gratis 1 Hari!</div>
                <div className="text-[11px] text-[#cbd5e1]">
                  Otomatis terkunci setelah 24 jam. Hanya 1× per HP.
                </div>
              </div>
              <button
                type="button"
                disabled={startingTrial}
                onClick={onStartTrial}
                className="shrink-0 cursor-pointer rounded-lg bg-[#10b981] px-3.5 py-2 text-xs font-bold text-[#052e16] hover:bg-[#34d399] disabled:opacity-60"
              >
                {startingTrial ? 'Membuka...' : 'Mulai Trial'}
              </button>
            </div>
          )}

          {trialStatus === 'expired' && (
            <div className="mb-4 rounded-xl border border-[#ef4444]/60 bg-[#450a0a]/80 px-4 py-3 text-xs leading-relaxed text-[#fecaca]">
              <strong className="text-white">Masa trial gratis 1 hari telah berakhir.</strong>{' '}
              Game terkunci otomatis. Silakan transfer{' '}
              <span className="font-bold text-[#fde68a]">{formatRupiah(settings.priceIdr)}</span> ke{' '}
              <span className="font-bold text-white">BSI {settings.accountNumber}</span> untuk mengaktifkan akses permanen di HP ini.
            </div>
          )}

          {tab === 'code' ? (
            <div>
              {!setupOpen ? (
                <form onSubmit={handleActivateCode} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#fde68a]">
                      Kode Aktivasi Pembeli atau Kode Admin
                    </label>
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value)}
                      placeholder="Contoh: JUZ30-ABCD-1234"
                      autoComplete="off"
                      className="w-full rounded-lg border border-[#d9a441]/40 bg-[#0b1120] px-4 py-3 text-sm font-semibold tracking-wider text-[#fef3c7] placeholder:text-[#64748b] focus:border-[#f5c451] focus:outline-none"
                    />
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#94a3b8]">
                      Kode pembeli otomatis terkunci pada perangkat ini setelah diaktifkan dan tidak dapat digunakan di HP lainnya.
                    </p>
                  </div>

                  {codeStatus.text && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                        codeStatus.kind === 'ok'
                          ? 'border-[#10b981]/60 bg-[#064e3b]/60 text-[#a7f3d0]'
                          : 'border-[#ef4444]/60 bg-[#7f1d1d]/40 text-[#fecaca]'
                      }`}
                    >
                      {codeStatus.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full cursor-pointer rounded-lg bg-[#10b981] px-5 py-3 text-sm font-bold text-[#052e16] transition-colors hover:bg-[#34d399] disabled:opacity-60"
                  >
                    {submitting ? 'Memverifikasi...' : 'Aktifkan & Mulai Bermain'}
                  </button>

                  {adminStatus.loaded && !adminStatus.configured && (
                    <button
                      type="button"
                      onClick={() => setSetupOpen(true)}
                      className="w-full cursor-pointer rounded-lg border border-[#d9a441]/40 bg-[#172138] px-4 py-2 text-xs font-semibold text-[#fde68a] hover:border-[#f5c451]"
                    >
                      Atur Kode Admin Pertama Kali
                    </button>
                  )}
                </form>
              ) : (
                <form onSubmit={handleFirstRunAdminSetup} className="space-y-4">
                  <div className="rounded-lg border border-[#d9a441]/40 bg-[#0b1120] p-3.5 text-xs leading-relaxed text-[#e8dfd0]">
                    Kode admin server belum diatur. Tetapkan kode akses admin pertama kali (disimpan terenkripsi di server selama sesi aktif). Untuk permanen, atur{' '}
                    <span className="font-semibold text-[#fde68a]">ADMIN_ACCESS_CODE</span> di Settings → Secrets.
                  </div>
                  <input
                    type="password"
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value)}
                    placeholder="Masukkan kode admin pilihan Anda (min. 6 karakter)"
                    className="w-full rounded-lg border border-[#d9a441]/40 bg-[#0b1120] px-4 py-3 text-sm text-[#fef3c7] focus:border-[#f5c451] focus:outline-none"
                  />
                  {codeStatus.text && (
                    <div className="rounded-lg border border-[#ef4444]/60 bg-[#7f1d1d]/40 px-3 py-2 text-xs text-[#fecaca]">
                      {codeStatus.text}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSetupOpen(false)}
                      className="cursor-pointer rounded-lg border border-white/15 px-4 py-2.5 text-xs font-semibold text-[#cbd5e1]"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 cursor-pointer rounded-lg bg-[#f5c451] px-4 py-2.5 text-xs font-bold text-[#141a24]"
                    >
                      Simpan Kode Admin
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* BSI Bank Transfer Details Card */}
              <div className="rounded-xl border border-[#10b981]/45 bg-[#0a1f1c] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#6ee7b7]">{settings.bankName}</span>
                  <span className="text-sm font-extrabold text-[#fef3c7] tabular-nums">
                    {formatRupiah(settings.priceIdr)}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-[#071412] px-3 py-2.5">
                  <div>
                    <div className="text-base font-bold tracking-wider text-white tabular-nums">
                      {settings.accountNumber}
                    </div>
                    <div className="text-xs text-[#a7f3d0]">a.n. {settings.accountHolder}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(settings.accountNumber, 'rek')}
                    className="flex cursor-pointer items-center gap-1 rounded-md border border-[#10b981]/50 bg-[#064e3b] px-2.5 py-1.5 text-xs font-semibold text-[#ecfdf5]"
                  >
                    {copiedKey === 'rek' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'rek' ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
              </div>

              {/* Active Pending/Approved Order View */}
              {activeOrderId && liveOrder ? (
                <div className="rounded-xl border border-[#d9a441]/45 bg-[#0b1120] p-4 text-center">
                  {liveOrder.status === 'approved' && liveOrder.licenseCode ? (
                    <>
                      <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#10b981]/20 text-[#34d399]">
                        <Check className="h-5 w-5" />
                      </div>
                      <h3 className="font-display text-base font-bold text-[#fde68a]">
                        Pembayaran Disetujui!
                      </h3>
                      <p className="mt-1 text-xs text-[#cbd5e1]">
                        Berikut kode aktivasi otomatis Anda (khusus untuk HP ini):
                      </p>
                      <div className="mt-3 flex items-center justify-center gap-2 rounded-lg border border-[#10b981]/50 bg-[#06241f] px-3 py-2.5">
                        <span className="font-mono text-lg font-bold tracking-widest text-[#6ee7b7]">
                          {liveOrder.licenseCode}
                        </span>
                        <button
                          onClick={() => copyText(liveOrder.licenseCode, 'code')}
                          className="cursor-pointer rounded bg-[#10b981]/20 p-1.5 text-[#a7f3d0]"
                        >
                          {copiedKey === 'code' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        </button>
                      </div>
                      <button
                        onClick={() => handleActivateCode(undefined, liveOrder.licenseCode)}
                        disabled={submitting}
                        className="mt-4 w-full cursor-pointer rounded-lg bg-[#10b981] px-4 py-3 text-sm font-bold text-[#052e16] hover:bg-[#34d399]"
                      >
                        Aktifkan & Kunci di HP Ini
                      </button>
                    </>
                  ) : liveOrder.status === 'rejected' ? (
                    <>
                      <p className="text-sm font-bold text-[#fca5a5]">
                        Pesanan belum dapat diverifikasi admin.
                      </p>
                      <p className="mt-1 text-xs text-[#cbd5e1]">
                        Pastikan nominal Rp 20.000 sesuai, lalu ajukan konfirmasi ulang.
                      </p>
                      <button
                        onClick={() => {
                          setStoredOrderId(null);
                          setActiveOrderId(null);
                          setLiveOrder(null);
                        }}
                        className="mt-3 cursor-pointer rounded-lg bg-[#f5c451] px-4 py-2 text-xs font-bold text-[#141a24]"
                      >
                        Buat Konfirmasi Baru
                      </button>
                    </>
                  ) : (
                    <>
                      <Clock className="mx-auto mb-2 h-8 w-8 text-[#f5c451]" />
                      <h3 className="text-sm font-bold text-[#fde68a]">
                        Menunggu Verifikasi Admin
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#cbd5e1]">
                        ID Pesanan: <span className="font-mono font-semibold text-white">{activeOrderId}</span>
                        <br />
                        Kode aktivasi akan muncul otomatis di layar ini segera setelah admin menyetujui transfer Anda.
                      </p>
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#10b981] px-4 py-2 text-xs font-bold text-[#052e16] hover:bg-[#34d399]"
                        >
                          <MessageCircle className="h-4 w-4" />
                          <span>Kirim Bukti Transfer via WhatsApp</span>
                        </a>
                      )}
                      <button
                        onClick={() => {
                          setStoredOrderId(null);
                          setActiveOrderId(null);
                          setLiveOrder(null);
                        }}
                        className="mt-3 block w-full cursor-pointer text-[11px] text-[#94a3b8] hover:text-white"
                      >
                        Ganti / buat pesanan lain
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitOrder} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                      Nama Lengkap Pembeli
                    </label>
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Nama sesuai pengirim transfer"
                      className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                      Nomor WhatsApp Aktif
                    </label>
                    <input
                      type="tel"
                      value={buyerContact}
                      onChange={(e) => setBuyerContact(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                      Catatan / Jam Transfer / 4 Digit Rek. Pengirim (Opsional)
                    </label>
                    <input
                      type="text"
                      value={transferRef}
                      onChange={(e) => setTransferRef(e.target.value)}
                      placeholder="Misal: Transfer jam 14:20 a.n. Budi"
                      className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                    />
                  </div>
                  {orderError && (
                    <p className="text-xs font-medium text-[#fca5a5]">{orderError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full cursor-pointer rounded-lg bg-[#f5c451] px-4 py-3 text-sm font-bold text-[#141a24] hover:bg-[#fde073] disabled:opacity-60"
                  >
                    {submitting ? 'Mengirim...' : 'Saya Sudah Transfer — Minta Kode Otomatis'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer: Google Admin shortcut */}
        <div className="flex items-center justify-between border-t border-[#d9a441]/20 bg-[#0e1525] px-5 py-3 text-xs">
          <span className="text-[#94a3b8]">Akses khusus pemilik?</span>
          {isGoogleAdmin ? (
            <button
              onClick={onOpenAdminPanel}
              className="flex cursor-pointer items-center gap-1.5 font-bold text-[#6ee7b7] hover:underline"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Buka Panel Admin</span>
            </button>
          ) : (
            <button
              onClick={onSignInAdminGoogle}
              className="flex cursor-pointer items-center gap-1.5 font-semibold text-[#fde68a] hover:underline"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Masuk Admin (Google)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
