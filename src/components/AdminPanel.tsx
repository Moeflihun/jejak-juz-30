import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  approveOrderAndIssueCode,
  createManualLicense,
  DEFAULT_PAYMENT_SETTINGS,
  fetchPaymentSettings,
  listLicensesForAdmin,
  listOrdersForAdmin,
  rejectOrder,
  revokeLicense,
  savePaymentSettings,
  type LicenseRecord,
  type PaymentOrder,
  type PaymentSettings,
} from '../firebase/licenseService';

interface AdminPanelProps {
  adminEmail: string;
  onSignOut: () => void;
  onClose: () => void;
}

export function AdminPanel({ adminEmail, onSignOut, onClose }: AdminPanelProps) {
  const [tab, setTab] = useState<'orders' | 'licenses' | 'settings'>('orders');
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [settings, setSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [manualBuyer, setManualBuyer] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ordList, licList, paySet] = await Promise.all([
        listOrdersForAdmin(),
        listLicensesForAdmin(),
        fetchPaymentSettings(),
      ]);
      setOrders(ordList);
      setLicenses(licList);
      setSettings(paySet);
    } catch {
      setMessage('Gagal memuat data admin. Pastikan Anda masuk dengan akun admin terverifikasi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1600);
  };

  const handleApprove = async (order: PaymentOrder) => {
    setBusyId(order.id);
    try {
      const code = await approveOrderAndIssueCode(order);
      setMessage(`Disetujui! Kode otomatis ${code} sudah dikirim ke layar HP ${order.buyerName}.`);
      await loadAll();
    } catch {
      setMessage('Gagal menyetujui pesanan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await rejectOrder(orderId);
      setMessage('Pesanan ditolak.');
      await loadAll();
    } catch {
      setMessage('Gagal menolak pesanan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('manual');
    try {
      const code = await createManualLicense(manualBuyer || 'Pembeli Langsung');
      setManualBuyer('');
      setMessage(`Kode baru dibuat: ${code} (terkunci pada HP pertama yang menggunakannya).`);
      await loadAll();
    } catch {
      setMessage('Gagal membuat kode baru.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (code: string) => {
    setBusyId(code);
    try {
      await revokeLicense(code);
      setMessage(`Kode ${code} telah dinonaktifkan.`);
      await loadAll();
    } catch {
      setMessage('Gagal mencabut kode.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('settings');
    try {
      await savePaymentSettings({
        bankName: settings.bankName,
        accountNumber: settings.accountNumber,
        accountHolder: settings.accountHolder,
        priceIdr: Number(settings.priceIdr) || 20000,
        whatsapp: settings.whatsapp,
      });
      setMessage('Pengaturan rekening BSI berhasil disimpan!');
    } catch {
      setMessage('Gagal menyimpan pengaturan BSI.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'pending').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070b14]/88 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#d9a441]/55 bg-[#121a2d] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d9a441]/25 bg-[#0e1525] px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#fde68a]">
              Panel Admin — Jejak Juz 30
            </h2>
            <p className="text-xs text-[#6ee7b7]">{adminEmail}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadAll}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#cbd5e1] hover:border-[#f5c451]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              onClick={onSignOut}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#fca5a5] hover:border-[#ef4444]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Tutup panel admin"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#cbd5e1] hover:border-[#f5c451]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-white/10 bg-[#0b1120] p-2">
          <button
            onClick={() => setTab('orders')}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold ${
              tab === 'orders'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Pesanan ({pendingCount} menunggu)</span>
          </button>
          <button
            onClick={() => setTab('licenses')}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold ${
              tab === 'licenses'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Kode Aktivasi ({licenses.length})</span>
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold ${
              tab === 'settings'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Rekening BSI</span>
          </button>
        </div>

        {message && (
          <div className="border-b border-[#10b981]/30 bg-[#06322b] px-5 py-2 text-xs font-semibold text-[#a7f3d0]">
            {message}
          </div>
        )}

        {/* Body */}
        <div className="scroll-gold flex-1 overflow-y-auto p-5">
          {tab === 'orders' && (
            <div className="space-y-3">
              {orders.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#94a3b8]">
                  Belum ada pesanan pembayaran masuk.
                </p>
              ) : (
                orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0e1525] p-4"
                  >
                    <div className="min-w-[220px] flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#fef3c7]">{o.buyerName}</span>
                        <span className="text-xs text-[#94a3b8]">· {o.buyerContact}</span>
                        <span className="text-xs font-semibold text-[#fde68a] tabular-nums">
                          · Rp {o.amount.toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-[#cbd5e1]">
                        Perangkat: {o.deviceLabel} · ID: <span className="font-mono">{o.id}</span>
                      </div>
                      {o.transferRef && (
                        <div className="mt-0.5 text-xs text-[#94a3b8]">Catatan: {o.transferRef}</div>
                      )}
                      {o.licenseCode && (
                        <div className="mt-1 text-xs font-bold text-[#6ee7b7]">
                          Kode diterbitkan: <span className="font-mono">{o.licenseCode}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {o.status === 'pending' ? (
                        <>
                          <button
                            disabled={busyId === o.id}
                            onClick={() => handleApprove(o)}
                            className="cursor-pointer rounded-lg bg-[#10b981] px-3.5 py-2 text-xs font-bold text-[#052e16] hover:bg-[#34d399] disabled:opacity-50"
                          >
                            Setujui & Buat Kode
                          </button>
                          <button
                            disabled={busyId === o.id}
                            onClick={() => handleReject(o.id)}
                            className="cursor-pointer rounded-lg border border-[#ef4444]/40 px-3 py-2 text-xs font-semibold text-[#fca5a5] hover:bg-[#7f1d1d]/30"
                          >
                            Tolak
                          </button>
                        </>
                      ) : (
                        <span
                          className={`text-xs font-bold ${
                            o.status === 'approved' ? 'text-[#34d399]' : 'text-[#fca5a5]'
                          }`}
                        >
                          {o.status === 'approved' ? 'Disetujui' : 'Ditolak'}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'licenses' && (
            <div className="space-y-4">
              <form onSubmit={handleCreateManual} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={manualBuyer}
                  onChange={(e) => setManualBuyer(e.target.value)}
                  placeholder="Nama pembeli (untuk buat kode manual)"
                  className="min-w-[220px] flex-1 rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busyId === 'manual'}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#10b981] px-4 py-2 text-xs font-bold text-[#052e16] hover:bg-[#34d399]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Buat Kode 1-HP Baru</span>
                </button>
              </form>

              <div className="space-y-2">
                {licenses.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#94a3b8]">
                    Belum ada kode aktivasi diterbitkan.
                  </p>
                ) : (
                  licenses.map((lic) => (
                    <div
                      key={lic.code}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0e1525] px-4 py-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold tracking-wider text-[#fef3c7]">
                            {lic.code}
                          </span>
                          <button
                            onClick={() => handleCopy(lic.code)}
                            className="cursor-pointer rounded bg-white/10 p-1 text-[#fde68a] hover:bg-white/20"
                          >
                            {copiedCode === lic.code ? (
                              <Check className="h-3.5 w-3.5 text-[#34d399]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <div className="mt-0.5 text-xs text-[#94a3b8]">
                          {lic.buyerName} ·{' '}
                          {lic.status === 'unused'
                            ? 'Belum dipakai'
                            : lic.status === 'bound'
                            ? `Terkunci di: ${lic.boundDeviceLabel || 'HP Pembeli'}`
                            : 'Dicabut'}
                        </div>
                      </div>

                      {lic.status !== 'revoked' && (
                        <button
                          disabled={busyId === lic.code}
                          onClick={() => handleRevoke(lic.code)}
                          className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#ef4444]/40 px-2.5 py-1.5 text-xs font-semibold text-[#fca5a5] hover:bg-[#7f1d1d]/30"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>Cabut</span>
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="max-w-lg space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#fde68a]">Nama Bank</label>
                <input
                  type="text"
                  value={settings.bankName}
                  onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#fde68a]">
                  Nomor Rekening BSI
                </label>
                <input
                  type="text"
                  value={settings.accountNumber}
                  onChange={(e) => setSettings({ ...settings, accountNumber: e.target.value })}
                  placeholder="Contoh: 7123456789"
                  className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#fde68a]">
                  Atas Nama Rekening
                </label>
                <input
                  type="text"
                  value={settings.accountHolder}
                  onChange={(e) => setSettings({ ...settings, accountHolder: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#fde68a]">
                  Harga Akses (Rupiah)
                </label>
                <input
                  type="number"
                  value={settings.priceIdr}
                  onChange={(e) => setSettings({ ...settings, priceIdr: Number(e.target.value) })}
                  className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#fde68a]">
                  Nomor WhatsApp Admin (opsional, untuk konfirmasi bukti transfer)
                </label>
                <input
                  type="text"
                  value={settings.whatsapp}
                  onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })}
                  placeholder="0812xxxxxxxx"
                  className="w-full rounded-lg border border-white/15 bg-[#0b1120] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'settings'}
                className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#f5c451] px-5 py-2.5 text-sm font-bold text-[#141a24] hover:bg-[#fde073]"
              >
                <Save className="h-4 w-4" />
                <span>Simpan Pengaturan BSI</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
