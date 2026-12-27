import { useEffect, useState } from 'react';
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
import {
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_WA_TEMPLATE,
  fetchPaymentSettings,
  redeemLicenseForDevice,
  submitPaymentOrder,
  type PaymentSettings,
} from '../firebase/licenseService';
import {
  generateOrderId,
  getPendingOrderStatus,
  setPendingOrderStatus,
  setStoredLicenseCode,
} from '../utils/deviceId';
import { formatTrialDurationLabel, type TrialPhase } from '../firebase/trialService';

interface PaymentGateModalProps {
  trialStatus?: TrialPhase;
  trialMinutes?: number;
  startingTrial?: boolean;
  onStartTrial?: () => void;
  onUnlockedByLicense: (code: string) => void;
  onUnlockedByAdminCode: (token: string) => void;
  onSignInAdminGoogle: () => void;
  isGoogleAdmin: boolean;
  onOpenAdminPanel: () => void;
  onClose: () => void;
}

interface SessionTransferSummary {
  orderId: string;
  buyerName: string;
  buyerContact: string;
  transferNote: string;
  amountIdr: number;
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function buildSafeWaHref(rawPhone: string, message: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  if (normalized.length < 9 || normalized.length > 15) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function PaymentGateModal({
  trialStatus = 'none',
  trialMinutes = 1440,
  startingTrial = false,
  onStartTrial,
  onUnlockedByLicense,
  onUnlockedByAdminCode,
  onSignInAdminGoogle,
  isGoogleAdmin,
  onOpenAdminPanel,
  onClose,
}: PaymentGateModalProps) {
  const trialDurationLabel = formatTrialDurationLabel(trialMinutes);
  const [tab, setTab] = useState<'code' | 'pay'>('code');
  const [settings, setSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [codeInput, setCodeInput] = useState('');
  const [codeStatus, setCodeStatus] = useState<{ kind: 'idle' | 'error' | 'ok'; text: string }>({
    kind: 'idle',
    text: '',
  });
  const [submitting, setSubmitting] = useState(false);

  // Separated admin first-run setup (only shown from footer when ADMIN_ACCESS_CODE isn't configured)
  const [adminStatus, setAdminStatus] = useState<{ configured: boolean; loaded: boolean }>({
    configured: true,
    loaded: false,
  });
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupCode, setSetupCode] = useState('');

  // Buyer transfer form — PII stays strictly in React memory (never persisted to localStorage or public DB)
  const [buyerName, setBuyerName] = useState('');
  const [buyerContact, setBuyerContact] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [orderError, setOrderError] = useState('');

  // Persisted local status only stores non-PII { orderId, status: 'MENUNGGU_VERIFIKASI' }
  const [pendingStatus, setPendingStatus] = useState(() => getPendingOrderStatus());
  const [sessionSummary, setSessionSummary] = useState<SessionTransferSummary | null>(null);
  const [copiedKey, setCopiedKey] = useState<'rek' | 'summary' | 'orderId' | null>(null);

  useEffect(() => {
    fetchPaymentSettings().then(setSettings);
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data: { configured?: boolean }) => {
        setAdminStatus({ configured: Boolean(data.configured), loaded: true });
      })
      .catch(() => setAdminStatus({ configured: true, loaded: true }));
  }, []);

  const copyText = (text: string, which: 'rek' | 'summary' | 'orderId') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(which);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleActivateCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = codeInput.trim();
    if (!raw) {
      setCodeStatus({ kind: 'error', text: 'Masukkan kode aktivasi yang diberikan admin.' });
      return;
    }

    setSubmitting(true);
    setCodeStatus({ kind: 'idle', text: '' });

    try {
      // Non-buyer codes are checked strictly on the server via /api/admin/verify-code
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
          window.setTimeout(() => onUnlockedByAdminCode(json.token!), 350);
          return;
        }
        if (json.needsSetup) {
          setAdminStatus({ configured: false, loaded: true });
          setCodeStatus({
            kind: 'error',
            text: 'Kode aktivasi tidak valid. Gunakan kode JUZ30-XXXX-YYYY dari admin.',
          });
          setSubmitting(false);
          return;
        }
        if (res.status === 401 || res.status === 429) {
          setCodeStatus({
            kind: 'error',
            text: json.error || 'Kode akses tidak valid. Gunakan kode JUZ30-XXXX-YYYY dari admin.',
          });
          setSubmitting(false);
          return;
        }
      }

      // Buyer activation code verified against admin-controlled Firestore license records (atomic transaction)
      const result = await redeemLicenseForDevice(raw);
      if (result.ok && result.code) {
        setStoredLicenseCode(result.code);
        setPendingOrderStatus(null);
        setPendingStatus(null);
        setSessionSummary(null);
        setCodeStatus({ kind: 'ok', text: result.message });
        window.setTimeout(() => onUnlockedByLicense(result.code!), 400);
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
        setCodeStatus({ kind: 'ok', text: 'Kode admin berhasil disimpan! Akses admin aktif.' });
        window.setTimeout(() => onUnlockedByAdminCode(json.token!), 350);
      } else {
        setCodeStatus({ kind: 'error', text: json.error || 'Gagal menyimpan kode admin.' });
      }
    } catch {
      setCodeStatus({ kind: 'error', text: 'Koneksi ke server gagal.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError('');

    const cleanName = buyerName.trim().slice(0, 80);
    const cleanPhone = buyerContact.trim().slice(0, 32);
    const cleanNote = transferNote.trim().slice(0, 120);

    if (cleanName.length < 2) {
      setOrderError('Nama lengkap pembeli wajib diisi.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setOrderError('Nomor WhatsApp aktif wajib diisi dengan benar.');
      return;
    }

    const orderId = generateOrderId();
    // Save ONLY non-PII status locally (does NOT unlock the game)
    const statusRecord = { orderId, status: 'MENUNGGU_VERIFIKASI' as const };
    setPendingOrderStatus(statusRecord);
    setPendingStatus(statusRecord);

    // Keep full summary solely in React session memory for copy / WhatsApp handoff
    setSessionSummary({
      orderId,
      buyerName: cleanName,
      buyerContact: cleanPhone,
      transferNote: cleanNote,
      amountIdr: settings.priceIdr,
    });

    // Sync live to Firestore orders collection so Admin Tab 4 receives it immediately
    try {
      await submitPaymentOrder({
        orderId,
        buyerName: cleanName,
        buyerContact: cleanPhone,
        transferRef: cleanNote,
        amount: settings.priceIdr,
      });
    } catch (err) {
      console.warn('Order saved locally only (cloud sync unavailable):', err);
    }
  };

  const resetPendingOrder = () => {
    setPendingOrderStatus(null);
    setPendingStatus(null);
    setSessionSummary(null);
    setOrderError('');
  };

  const summaryText = (() => {
    if (sessionSummary) {
      const tpl = settings.waTemplate?.trim() || DEFAULT_WA_TEMPLATE;
      return tpl
        .replaceAll('{orderId}', sessionSummary.orderId)
        .replaceAll('{nominal}', formatRupiah(sessionSummary.amountIdr))
        .replaceAll('{bank}', settings.bankName)
        .replaceAll('{nama}', sessionSummary.buyerName)
        .replaceAll('{wa}', sessionSummary.buyerContact)
        .replaceAll('{catatan}', sessionSummary.transferNote || '-');
    }
    if (pendingStatus) {
      return [
        "Assalamu'alaikum Admin Jejak Juz 30,",
        'Saya ingin menindaklanjuti konfirmasi transfer:',
        `• Order ID: ${pendingStatus.orderId}`,
        `• Nominal: ${formatRupiah(settings.priceIdr)} (${settings.bankName})`,
        '• Status: MENUNGGU_VERIFIKASI',
        '',
        'Mohon info status verifikasi & kode aktivasi. Terima kasih.',
      ].join('\n');
    }
    return '';
  })();

  const waHref = summaryText ? buildSafeWaHref(settings.whatsapp, summaryText) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070b14]/88 p-3 sm:p-4"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#d9a441]/55 bg-[#121a2d] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#d9a441]/25 bg-[#0e1525] px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#fde68a] sm:text-lg">
              Aktivasi Akses Jejak Juz 30
            </h2>
            <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-snug text-[#cbd5e1]">
              <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10b981]" />
              <span>
                Kode aktivasi berlaku untuk 1 akun/sesi terverifikasi; jika ganti HP atau bersihkan
                cache, hubungi admin dengan menyertakan <span className="font-mono text-[#fde68a]">order_id</span>.
              </span>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#cbd5e1] hover:border-[#f5c451]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex gap-1 border-b border-white/10 bg-[#0b1120] p-2">
          <button
            type="button"
            onClick={() => {
              setSetupOpen(false);
              setTab('code');
            }}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
              tab === 'code' && !setupOpen
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Masukkan Kode</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSetupOpen(false);
              setTab('pay');
            }}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
              tab === 'pay' && !setupOpen
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Bayar {formatRupiah(settings.priceIdr)} (BSI)</span>
          </button>
        </div>

        {/* Body */}
        <div className="scroll-gold flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {/* Trial banner: preserved for buyers */}
          {!setupOpen && trialStatus === 'none' && onStartTrial && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10b981]/50 bg-[#06322b]/85 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#a7f3d0]">
                  Belum yakin? Coba Gratis {trialDurationLabel}!
                </div>
                <div className="text-[11px] text-[#cbd5e1]">
                  Otomatis terkunci setelah {trialDurationLabel.toLowerCase()}. Hanya 1× per sesi perangkat.
                </div>
              </div>
              <button
                type="button"
                disabled={startingTrial}
                onClick={onStartTrial}
                className="shrink-0 cursor-pointer rounded-lg bg-[#10b981] px-3.5 py-2 text-xs font-bold text-[#052e16] hover:bg-[#34d399] disabled:opacity-60"
              >
                {startingTrial ? 'Membuka...' : `Coba Gratis ${trialDurationLabel}`}
              </button>
            </div>
          )}

          {!setupOpen && trialStatus === 'expired' && (
            <div className="mb-4 rounded-xl border border-[#ef4444]/60 bg-[#450a0a]/80 px-4 py-3 text-xs leading-relaxed text-[#fecaca]">
              <strong className="text-white">
                Masa trial gratis {trialDurationLabel.toLowerCase()} telah berakhir.
              </strong>{' '}
              Game terkunci otomatis. Silakan transfer manual{' '}
              <span className="font-bold text-[#fde68a]">{formatRupiah(settings.priceIdr)}</span> ke{' '}
              <span className="font-bold text-white">{settings.bankName} {settings.accountNumber}</span> lalu konfirmasi ke WhatsApp Admin.
            </div>
          )}

          {setupOpen ? (
            <form onSubmit={handleFirstRunAdminSetup} className="space-y-4">
              <div className="rounded-lg border border-[#d9a441]/40 bg-[#0b1120] p-3.5 text-xs leading-relaxed text-[#e8dfd0]">
                <strong className="text-[#fde68a]">Setup Admin Server (Khusus Pemilik).</strong>{' '}
                Tetapkan kode akses admin pertama kali (disimpan terenkripsi di server selama sesi aktif). Untuk permanen, atur{' '}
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
          ) : tab === 'code' ? (
            <form onSubmit={handleActivateCode} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#fde68a]">
                  Kode Aktivasi dari Admin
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
                  Kode diverifikasi ke server/daftar kode yang dikontrol admin setelah mutasi transfer dicek. Tidak ada kode bawaan di aplikasi.
                </p>
              </div>

              {pendingStatus && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#f59e0b]/40 bg-[#451a03]/45 px-3 py-2 text-[11px] text-[#fde68a]">
                  <span>
                    Status pesanan <span className="font-mono font-bold">{pendingStatus.orderId}</span>:{' '}
                    <span className="font-bold">MENUNGGU_VERIFIKASI</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('pay')}
                    className="shrink-0 cursor-pointer font-bold underline hover:text-white"
                  >
                    Detail
                  </button>
                </div>
              )}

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
            </form>
          ) : (
            <div className="space-y-4">
              {/* Compact BSI Bank Transfer Details Card */}
              <div className="rounded-xl border border-[#10b981]/45 bg-[#0a1f1c] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#6ee7b7]">{settings.bankName}</span>
                  <span className="text-sm font-extrabold text-[#fef3c7] tabular-nums">
                    {formatRupiah(settings.priceIdr)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[#071412] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-base font-bold tracking-wider text-white tabular-nums">
                      {settings.accountNumber}
                    </div>
                    <div className="truncate text-[11px] text-[#a7f3d0]">
                      a.n. {settings.accountHolder}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(settings.accountNumber, 'rek')}
                    className="flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#10b981]/50 bg-[#064e3b] px-2.5 py-1.5 text-xs font-semibold text-[#ecfdf5] hover:bg-[#047857]"
                  >
                    {copiedKey === 'rek' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'rek' ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-snug text-[#a7f3d0]/85">
                  Pembayaran dilakukan secara transfer manual. Akses game tidak terbuka otomatis sebelum admin memverifikasi mutasi.
                </p>
              </div>

              {/* Pending Verification Summary View */}
              {pendingStatus ? (
                <div className="space-y-3 rounded-xl border border-[#f59e0b]/45 bg-[#0b1120] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-5 w-5 text-[#f5c451]" />
                      <div>
                        <div className="text-xs font-bold text-[#fde68a]">MENUNGGU_VERIFIKASI</div>
                        <div className="text-[11px] text-[#94a3b8]">Menunggu cek mutasi oleh admin</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(pendingStatus.orderId, 'orderId')}
                      className="flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-[#121a2d] px-2 py-1 text-[10px] font-mono font-bold text-[#fde68a] hover:border-[#f5c451]"
                    >
                      <span>{pendingStatus.orderId}</span>
                      {copiedKey === 'orderId' ? (
                        <Check className="h-3 w-3 text-[#34d399]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>

                  {/* Copyable summary box */}
                  <div className="rounded-lg border border-white/10 bg-[#121a2d] p-3 text-left text-[11px] leading-relaxed text-[#e2e8f0]">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-bold text-[#fde68a]">Ringkasan untuk WhatsApp Admin</span>
                      <button
                        type="button"
                        onClick={() => copyText(summaryText, 'summary')}
                        className="flex cursor-pointer items-center gap-1 rounded bg-[#1e293b] px-2 py-0.5 text-[10px] font-semibold text-[#a7f3d0] hover:bg-[#334155]"
                      >
                        {copiedKey === 'summary' ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedKey === 'summary' ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap break-words font-sans text-[11px] text-[#cbd5e1]">
                      {summaryText}
                    </pre>
                  </div>

                  {!sessionSummary && (
                    <p className="text-[10px] leading-snug text-[#94a3b8]">
                      Demi privasi, nama &amp; nomor WA tidak disimpan di penyimpanan perangkat. Hanya <span className="font-mono">order_id</span> dan status <span className="font-mono">MENUNGGU_VERIFIKASI</span> yang disimpan sementara.
                    </p>
                  )}

                  <div className="flex flex-col gap-2">
                    {waHref ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10b981] px-4 py-2.5 text-xs font-bold text-[#052e16] transition-colors hover:bg-[#34d399]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Kirim ke WhatsApp Admin</span>
                      </a>
                    ) : (
                      <p className="rounded-lg border border-white/10 bg-[#121a2d] px-3 py-2 text-[11px] text-[#fde68a]">
                        Nomor WhatsApp admin belum diatur di panel admin. Silakan salin ringkasan di atas lalu kirimkan ke admin.
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => setTab('code')}
                      className="w-full cursor-pointer rounded-lg border border-[#d9a441]/45 bg-[#172138] px-4 py-2 text-xs font-semibold text-[#fde68a] hover:border-[#f5c451]"
                    >
                      Sudah Dapat Kode? Masukkan Kode
                    </button>

                    <button
                      type="button"
                      onClick={resetPendingOrder}
                      className="w-full cursor-pointer text-[11px] text-[#94a3b8] hover:text-white"
                    >
                      Buat ringkasan konfirmasi baru
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleConfirmTransfer} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                      Nama Lengkap Pembeli
                    </label>
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Nama sesuai pengirim transfer"
                      maxLength={80}
                      className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                      Nomor WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={buyerContact}
                      onChange={(e) => setBuyerContact(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      maxLength={32}
                      className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                      Catatan / Jam Transfer / 4 Digit Rek
                    </label>
                    <input
                      type="text"
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      placeholder="Misal: Jam 14:20 · 4 digit akhir 7586"
                      maxLength={120}
                      className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                    />
                  </div>

                  <p className="text-[10px] leading-snug text-[#94a3b8]">
                    Nama &amp; nomor WA hanya dipakai untuk menyiapkan pesan konfirmasi WhatsApp dan tidak disimpan ke penyimpanan publik.
                  </p>

                  {orderError && (
                    <p className="text-xs font-medium text-[#fca5a5]">{orderError}</p>
                  )}

                  <button
                    type="submit"
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#f5c451] px-4 py-3 text-sm font-bold text-[#141a24] transition-colors hover:bg-[#fde073]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Konfirmasi Transfer ke WhatsApp Admin</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer: strictly separated Admin access */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#d9a441]/20 bg-[#0e1525] px-4 py-3 text-xs sm:px-5">
          <span className="text-[#94a3b8]">Menu terpisah pemilik</span>
          <div className="flex items-center gap-3">
            {adminStatus.loaded && !adminStatus.configured && !isGoogleAdmin && (
              <button
                type="button"
                onClick={() => {
                  setCodeStatus({ kind: 'idle', text: '' });
                  setSetupOpen(true);
                }}
                className="cursor-pointer text-[11px] font-medium text-[#cbd5e1] underline hover:text-[#fde68a]"
              >
                Setup Kode Admin
              </button>
            )}
            {isGoogleAdmin ? (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="flex cursor-pointer items-center gap-1.5 font-bold text-[#6ee7b7] hover:underline"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Buka Panel Admin</span>
              </button>
            ) : (
              <button
                type="button"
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
    </div>
  );
}
