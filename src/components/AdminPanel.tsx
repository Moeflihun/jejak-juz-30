import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Cloud,
  CloudOff,
  Copy,
  CreditCard,
  FlaskConical,
  Gamepad2,
  KeyRound,
  LogOut,
  Megaphone,
  MessageCircle,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  ShieldOff,
  ShoppingBag,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_GAME_CONFIG,
  DEFAULT_WEAPONS_CONFIG,
  loadLocalGameConfig,
  saveGameConfig,
  subscribeGameConfig,
  type EditableWeaponKey,
  type GameConfig,
} from '../firebase/gameConfigService';
import {
  approveOrderAndIssueCode,
  createManualLicense,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_WA_TEMPLATE,
  deleteOrder,
  deleteRevokedLicense,
  rejectOrder,
  revokeLicense,
  savePaymentSettings,
  subscribeLicensesForAdmin,
  subscribeOrdersForAdmin,
  subscribePaymentSettings,
  type LicenseRecord,
  type PaymentOrder,
  type PaymentSettings,
} from '../firebase/licenseService';
import { formatTrialDurationLabel } from '../firebase/trialService';

interface AdminPanelProps {
  adminEmail: string;
  adminInvincible: boolean;
  adminTrialBypass: boolean;
  onToggleAdminInvincible: (next: boolean) => void;
  onToggleAdminTrialBypass: (next: boolean) => void;
  onResetTrial: () => Promise<{ cloudCleared: boolean }>;
  onGameConfigApplied: (cfg: GameConfig) => void;
  onPaymentSettingsApplied: (settings: PaymentSettings) => void;
  onSignOut: () => void;
  onClose: () => void;
}

type AdminTab = 'game' | 'payment' | 'codes' | 'orders';

const WEAPON_META: Array<{
  key: EditableWeaponKey;
  tabLabel: string;
  rangeLabel: string;
}> = [
  { key: 'pisau', tabLabel: '1. Pisau', rangeLabel: 'Jarak Serang (unit)' },
  { key: 'pedang', tabLabel: '2. Pedang', rangeLabel: 'Jarak Serang (unit)' },
  { key: 'panah', tabLabel: '3. Panah', rangeLabel: 'Kecepatan Proyektil' },
  { key: 'pistol', tabLabel: '4. Pistol', rangeLabel: 'Kecepatan Proyektil' },
];

function cloneDefaultGameConfig(): GameConfig {
  return {
    ...DEFAULT_GAME_CONFIG,
    weapons: {
      pisau: { ...DEFAULT_WEAPONS_CONFIG.pisau },
      pedang: { ...DEFAULT_WEAPONS_CONFIG.pedang },
      panah: { ...DEFAULT_WEAPONS_CONFIG.panah },
      pistol: { ...DEFAULT_WEAPONS_CONFIG.pistol },
    },
  };
}

function formatOrderTime(order: PaymentOrder): string {
  const ms = order.createdAt?.toMillis?.();
  if (!ms) return 'Baru saja';
  try {
    return new Date(ms).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Baru saja';
  }
}

function buildSafeWaReplyHref(order: PaymentOrder): string | null {
  const digits = (order.buyerContact || '').replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  if (normalized.length < 9 || normalized.length > 15) return null;

  const lines = [
    `Assalamu'alaikum ${order.buyerName},`,
    `Terima kasih! Pembayaran Anda sebesar Rp ${Number(order.amount || 0).toLocaleString('id-ID')} (Order ID: ${order.id}) telah kami verifikasi.`,
    '',
    order.licenseCode
      ? `Kode Aktivasi Anda: *${order.licenseCode}*`
      : 'Pesanan Anda sedang kami proses.',
    '',
    'Cara mengaktifkan:',
    '1. Buka game *Jejak Juz 30: Petualangan Umar*',
    '2. Ketuk tombol *Aktivasi* di layar utama',
    '3. Masukkan kode di atas lalu tekan *Aktifkan*',
    '',
    'Kode berlaku untuk 1 perangkat. Selamat bermain & semangat menghafal Juz 30!',
  ];
  return `https://wa.me/${normalized}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function AdminPanel({
  adminEmail,
  adminInvincible,
  adminTrialBypass,
  onToggleAdminInvincible,
  onToggleAdminTrialBypass,
  onResetTrial,
  onGameConfigApplied,
  onPaymentSettingsApplied,
  onSignOut,
  onClose,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('game');
  const [weaponTab, setWeaponTab] = useState<EditableWeaponKey>('pisau');

  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [gameConfig, setGameConfig] = useState<GameConfig>(() => loadLocalGameConfig());
  const [gameDirty, setGameDirty] = useState(false);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [paymentDirty, setPaymentDirty] = useState(false);

  const [gameSync, setGameSync] = useState<'live' | 'local'>('live');
  const [paymentSync, setPaymentSync] = useState<'live' | 'local'>('live');
  const [ordersSync, setOrdersSync] = useState<'live' | 'local'>('live');
  const [codesSync, setCodesSync] = useState<'live' | 'local'>('live');

  const [manualBuyer, setManualBuyer] = useState('');
  const [manualCustomCode, setManualCustomCode] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'license' | 'order';
    id: string;
    label: string;
  } | null>(null);

  const isCloudLive =
    gameSync === 'live' && paymentSync === 'live' && ordersSync === 'live' && codesSync === 'live';

  // Live Firestore subscriptions (onSnapshot) for all 4 domains
  useEffect(() => {
    const unsubGame = subscribeGameConfig(
      (cfg) => {
        if (!gameDirty) setGameConfig(cfg);
      },
      (status) => setGameSync(status)
    );
    const unsubPay = subscribePaymentSettings(
      (pay) => {
        if (!paymentDirty) setPaymentSettings(pay);
      },
      (status) => setPaymentSync(status)
    );
    const unsubOrders = subscribeOrdersForAdmin(
      (list) => {
        setOrders(list);
        setOrdersSync('live');
      },
      () => setOrdersSync('local')
    );
    const unsubLicenses = subscribeLicensesForAdmin(
      (list) => {
        setLicenses(list);
        setCodesSync('live');
      },
      () => setCodesSync('local')
    );

    return () => {
      unsubGame();
      unsubPay();
      unsubOrders();
      unsubLicenses();
    };
  }, [gameDirty, paymentDirty]);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const copyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const updateGameField = <K extends keyof GameConfig>(key: K, value: GameConfig[K]) => {
    setGameDirty(true);
    setGameConfig((prev) => ({ ...prev, [key]: value }));
  };

  const updateWeaponField = (
    key: EditableWeaponKey,
    field: 'name' | 'damage' | 'cooldown' | 'rangeOrSpeed' | 'description',
    value: string | number
  ) => {
    setGameDirty(true);
    setGameConfig((prev) => ({
      ...prev,
      weapons: {
        ...prev.weapons,
        [key]: {
          ...prev.weapons[key],
          [field]: value,
        },
      },
    }));
  };

  const handleResetOneWeapon = (key: EditableWeaponKey) => {
    setGameDirty(true);
    setGameConfig((prev) => ({
      ...prev,
      weapons: {
        ...prev.weapons,
        [key]: { ...DEFAULT_WEAPONS_CONFIG[key] },
      },
    }));
    setMessage({
      kind: 'ok',
      text: `Nilai senjata ${DEFAULT_WEAPONS_CONFIG[key].name} dikembalikan ke default. Klik Simpan Pengaturan Game untuk menyinkronkan.`,
    });
  };

  const handleResetAllWeapons = () => {
    setGameDirty(true);
    setGameConfig((prev) => ({
      ...prev,
      weapons: {
        pisau: { ...DEFAULT_WEAPONS_CONFIG.pisau },
        pedang: { ...DEFAULT_WEAPONS_CONFIG.pedang },
        panah: { ...DEFAULT_WEAPONS_CONFIG.panah },
        pistol: { ...DEFAULT_WEAPONS_CONFIG.pistol },
      },
    }));
    setMessage({
      kind: 'ok',
      text: 'Semua 4 senjata dikembalikan ke default. Klik Simpan Pengaturan Game untuk menyinkronkan.',
    });
  };

  const handleResetAllGameDefaults = () => {
    setGameDirty(true);
    setGameConfig(cloneDefaultGameConfig());
    setMessage({
      kind: 'ok',
      text: 'Semua pengaturan game dikembalikan ke standar awal. Klik Simpan Pengaturan Game untuk menerapkan.',
    });
  };

  const handleSaveGameConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('game');
    try {
      const res = await saveGameConfig({
        trialMinutes: Number(gameConfig.trialMinutes) || 1440,
        healPerAyatPercent: Number(gameConfig.healPerAyatPercent) || 0,
        minRecitationPassPct: Number(gameConfig.minRecitationPassPct) || 65,
        playerHpMult: Number(gameConfig.playerHpMult) || 1,
        playerDamageMult: Number(gameConfig.playerDamageMult) || 1,
        enemyHpMult: Number(gameConfig.enemyHpMult) || 1,
        enemyDamageMult: Number(gameConfig.enemyDamageMult) || 1,
        dragonShieldMult: Number(gameConfig.dragonShieldMult) || 1,
        maintenanceMode: Boolean(gameConfig.maintenanceMode),
        liveAnnouncement: gameConfig.liveAnnouncement.trim().slice(0, 240),
        weapons: gameConfig.weapons,
      });
      setGameConfig(res.config);
      setGameDirty(false);
      onGameConfigApplied(res.config);
      setMessage({
        kind: 'ok',
        text: 'Pengaturan game disimpan & langsung aktif live di semua perangkat!',
      });
    } catch {
      setGameDirty(false);
      onGameConfigApplied(gameConfig);
      setMessage({
        kind: 'error',
        text: 'Pengaturan tersimpan lokal di perangkat ini, namun gagal sinkron ke Cloud. Periksa koneksi / izin akun admin.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('payment');
    try {
      const payload: Omit<PaymentSettings, 'updatedAt'> = {
        bankName: paymentSettings.bankName.trim() || DEFAULT_PAYMENT_SETTINGS.bankName,
        accountNumber: paymentSettings.accountNumber.trim(),
        accountHolder: paymentSettings.accountHolder.trim(),
        priceIdr: Number(paymentSettings.priceIdr) || 20000,
        whatsapp: paymentSettings.whatsapp.trim(),
        waTemplate: paymentSettings.waTemplate?.trim() || DEFAULT_WA_TEMPLATE,
      };
      await savePaymentSettings(payload);
      setPaymentDirty(false);
      onPaymentSettingsApplied(payload);
      setMessage({
        kind: 'ok',
        text: 'Pengaturan rekening & WhatsApp berhasil disimpan dan langsung live!',
      });
    } catch {
      setMessage({
        kind: 'error',
        text: 'Gagal menyimpan pengaturan rekening & WA ke Cloud.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('manual');
    try {
      const code = await createManualLicense(
        manualBuyer || 'Pembeli Langsung',
        manualCustomCode || undefined
      );
      setManualBuyer('');
      setManualCustomCode('');
      setMessage({
        kind: 'ok',
        text: `Kode baru dibuat: ${code} (terkunci pada perangkat pertama yang mengaktifkannya).`,
      });
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat kode baru.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (code: string) => {
    setBusyId(code);
    try {
      await revokeLicense(code);
      setMessage({ kind: 'ok', text: `Kode ${code} berhasil dicabut.` });
    } catch {
      setMessage({ kind: 'error', text: 'Gagal mencabut kode.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveOrder = async (order: PaymentOrder) => {
    setBusyId(order.id);
    try {
      const code = await approveOrderAndIssueCode(order);
      setMessage({
        kind: 'ok',
        text: `Terverifikasi! Kode ${code} dibuat untuk ${order.buyerName}. Klik "Balas ke WA & Kirim Kode" untuk mengirim.`,
      });
    } catch {
      setMessage({ kind: 'error', text: 'Gagal memverifikasi pesanan.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectOrder = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await rejectOrder(orderId);
      setMessage({ kind: 'ok', text: 'Status pesanan diubah menjadi Ditolak.' });
    } catch {
      setMessage({ kind: 'error', text: 'Gagal menolak pesanan.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleExecuteDelete = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.id);
    try {
      if (confirmDelete.kind === 'license') {
        await deleteRevokedLicense(confirmDelete.id);
        setLicenses((prev) => prev.filter((item) => item.code !== confirmDelete.id));
        setMessage({ kind: 'ok', text: `Kode ${confirmDelete.id} berhasil dihapus permanen.` });
      } else {
        await deleteOrder(confirmDelete.id);
        setOrders((prev) => prev.filter((item) => item.id !== confirmDelete.id));
        setMessage({ kind: 'ok', text: `Pesanan ${confirmDelete.label} berhasil dihapus.` });
      }
      setConfirmDelete(null);
    } catch {
      setConfirmDelete(null);
      setMessage({
        kind: 'error',
        text: 'Gagal menghapus data. Pastikan koneksi aktif dan Anda masuk sebagai admin terverifikasi.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleResetTrialClick = async () => {
    setBusyId('resetTrial');
    try {
      const res = await onResetTrial();
      setMessage({
        kind: 'ok',
        text: res.cloudCleared
          ? 'Data uji coba perangkat ini di Cloud & lokal berhasil direset. Anda dapat menguji trial dari awal.'
          : 'Data uji coba lokal berhasil direset (catatan Cloud tidak dapat dihapus saat offline).',
      });
    } finally {
      setBusyId(null);
    }
  };

  const activeWeapon = gameConfig.weapons[weaponTab];
  const activeWeaponMeta = WEAPON_META.find((m) => m.key === weaponTab)!;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a14]/90 p-2 sm:p-4"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#d9a441]/55 bg-[#10182a] shadow-2xl">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#d9a441]/25 bg-[#0b1220] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-[#fde68a] sm:text-lg">
                Panel Admin — Jejak Juz 30
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                  isCloudLive
                    ? 'border-[#10b981]/50 bg-[#06322b] text-[#6ee7b7]'
                    : 'border-[#f59e0b]/50 bg-[#451a03] text-[#fde68a]'
                }`}
              >
                {isCloudLive ? (
                  <>
                    <Cloud className="h-3 w-3" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#34d399]" />
                    <span>Sinkron Live Semua Perangkat</span>
                  </>
                ) : (
                  <>
                    <CloudOff className="h-3 w-3" />
                    <span>Mode Lokal (Offline)</span>
                  </>
                )}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[#94a3b8]">{adminEmail}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleResetTrialClick}
              disabled={busyId === 'resetTrial'}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#141f36] px-2.5 py-1.5 text-[11px] font-semibold text-[#e2e8f0] hover:border-[#f5c451] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#38bdf8]" />
              <span>{busyId === 'resetTrial' ? 'Mereset...' : 'Reset Uji Coba'}</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ef4444]/35 bg-[#450a0a]/45 px-2.5 py-1.5 text-[11px] font-semibold text-[#fca5a5] hover:border-[#ef4444]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar Cloud</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel admin"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#141f36] text-[#cbd5e1] hover:border-[#f5c451]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Admin Quick Toggles Bar */}
        <div className="grid grid-cols-1 gap-2 border-b border-white/10 bg-[#0d1525] px-4 py-2.5 sm:grid-cols-2 sm:px-5">
          {/* Uji Coba Admin */}
          <div
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
              adminTrialBypass
                ? 'border-[#38bdf8]/45 bg-[#082f49]/55'
                : 'border-white/10 bg-[#111b2e]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <FlaskConical
                className={`h-4 w-4 shrink-0 ${
                  adminTrialBypass ? 'text-[#38bdf8]' : 'text-[#94a3b8]'
                }`}
              />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold text-[#e2e8f0]">
                  Uji Coba Admin: {adminTrialBypass ? 'ON' : 'OFF'}
                </p>
                <p className="truncate text-[10px] text-[#94a3b8]">
                  Buka semua stage & senjata tanpa aktivasi
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={adminTrialBypass}
              onClick={() => {
                const next = !adminTrialBypass;
                onToggleAdminTrialBypass(next);
                setMessage({
                  kind: 'ok',
                  text: next
                    ? 'Uji Coba Admin AKTIF: Anda bebas menguji semua stage tanpa terblokir kode aktivasi.'
                    : 'Uji Coba Admin NONAKTIF.',
                });
              }}
              className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                adminTrialBypass
                  ? 'border-[#38bdf8] bg-[#0284c7] text-white hover:bg-[#38bdf8] hover:text-[#082f49]'
                  : 'border-white/20 bg-[#1e293b] text-[#fde68a] hover:border-[#f5c451]'
              }`}
            >
              {adminTrialBypass ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Mode Kebal Admin */}
          <div
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
              adminInvincible
                ? 'border-[#10b981]/45 bg-[#06322b]/70'
                : 'border-white/10 bg-[#111b2e]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              {adminInvincible ? (
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#34d399]" />
              ) : (
                <ShieldOff className="h-4 w-4 shrink-0 text-[#94a3b8]" />
              )}
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold text-[#e2e8f0]">
                  Mode Kebal Admin: {adminInvincible ? 'ON' : 'OFF'}
                </p>
                <p className="truncate text-[10px] text-[#94a3b8]">
                  Kebal dari cyborg, jebakan, lava & jatuh
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={adminInvincible}
              onClick={() => {
                const next = !adminInvincible;
                onToggleAdminInvincible(next);
                setMessage({
                  kind: 'ok',
                  text: next
                    ? 'Mode Kebal Admin AKTIF: darah Umar tidak akan berkurang.'
                    : 'Mode Kebal Admin NONAKTIF: damage kembali normal.',
                });
              }}
              className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                adminInvincible
                  ? 'border-[#34d399] bg-[#10b981] text-[#052e16] hover:bg-[#34d399]'
                  : 'border-white/20 bg-[#1e293b] text-[#fde68a] hover:border-[#f5c451]'
              }`}
            >
              {adminInvincible ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* 4 Main Navigation Tabs */}
        <nav className="flex flex-wrap gap-1 border-b border-white/10 bg-[#090f1d] p-2 sm:px-4">
          <button
            type="button"
            onClick={() => setTab('game')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
              tab === 'game'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            <span>Pengaturan Game</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('payment')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
              tab === 'payment'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Rekening & WA</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('codes')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
              tab === 'codes'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Kode ({licenses.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
              tab === 'orders'
                ? 'bg-[#f5c451] text-[#141a24]'
                : 'text-[#cbd5e1] hover:bg-[#162138]'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Pesanan ({orders.length})</span>
            {pendingOrdersCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                  tab === 'orders'
                    ? 'bg-[#052e16] text-[#6ee7b7]'
                    : 'bg-[#ef4444] text-white'
                }`}
              >
                {pendingOrdersCount}
              </span>
            )}
          </button>
        </nav>

        {/* Feedback banner */}
        {message && (
          <div
            className={`flex items-center justify-between gap-2 border-b px-4 py-2 text-xs font-semibold sm:px-5 ${
              message.kind === 'error'
                ? 'border-[#ef4444]/40 bg-[#450a0a] text-[#fecaca]'
                : 'border-[#10b981]/30 bg-[#06322b] text-[#a7f3d0]'
            }`}
          >
            <span>{message.text}</span>
            <button
              type="button"
              onClick={() => setMessage(null)}
              className="cursor-pointer opacity-75 hover:opacity-100"
              aria-label="Tutup pesan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Tab Body */}
        <div className="scroll-gold flex-1 overflow-y-auto p-4 sm:p-5">
          {/* ============ TAB 1: PENGATURAN GAME ============ */}
          {tab === 'game' && (
            <form onSubmit={handleSaveGameConfig} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#fde68a]">
                    Parameter Gameplay Live
                  </h3>
                  <p className="text-[11px] text-[#94a3b8]">
                    Semua perubahan langsung aktif di seluruh perangkat pemain setelah disimpan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetAllGameDefaults}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#162138] px-3 py-1.5 text-[11px] font-semibold text-[#cbd5e1] hover:border-[#f5c451]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Default</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3">
                  <span className="mb-1 block text-[11px] font-semibold text-[#fde68a]">
                    Uji Coba (Menit)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10080}
                    step={1}
                    value={gameConfig.trialMinutes}
                    onChange={(e) => updateGameField('trialMinutes', Number(e.target.value))}
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-sm font-semibold text-white tabular-nums focus:border-[#f5c451] focus:outline-none"
                  />
                  <span className="mt-1 block text-[10px] text-[#64748b]">
                    Tampil di tombol: <span className="font-semibold text-[#6ee7b7]">Coba Gratis {formatTrialDurationLabel(gameConfig.trialMinutes)}</span>
                  </span>
                </label>

                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3">
                  <span className="mb-1 block text-[11px] font-semibold text-[#fde68a]">
                    Bonus Darah Tiap Tugu (%)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={gameConfig.healPerAyatPercent}
                    onChange={(e) =>
                      updateGameField('healPerAyatPercent', Number(e.target.value))
                    }
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-sm font-semibold text-white tabular-nums focus:border-[#f5c451] focus:outline-none"
                  />
                  <span className="mt-1 block text-[10px] text-[#64748b]">
                    Default: 20% dari max HP
                  </span>
                </label>

                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3">
                  <span className="mb-1 block text-[11px] font-semibold text-[#fde68a]">
                    Wajib Lafal Ayat (%)
                  </span>
                  <input
                    type="number"
                    min={30}
                    max={100}
                    step={1}
                    value={gameConfig.minRecitationPassPct}
                    onChange={(e) =>
                      updateGameField('minRecitationPassPct', Number(e.target.value))
                    }
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-sm font-semibold text-white tabular-nums focus:border-[#f5c451] focus:outline-none"
                  />
                  <span className="mt-1 block text-[10px] text-[#64748b]">
                    Ambang lulus Tugu AYAT (30–100%)
                  </span>
                </label>

                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3">
                  <span className="mb-1 block text-[11px] font-semibold text-[#fde68a]">
                    Perisai Raja Naga (×)
                  </span>
                  <input
                    type="number"
                    min={0.25}
                    max={10}
                    step={0.05}
                    value={gameConfig.dragonShieldMult}
                    onChange={(e) => updateGameField('dragonShieldMult', Number(e.target.value))}
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-sm font-semibold text-white tabular-nums focus:border-[#f5c451] focus:outline-none"
                  />
                  <span className="mt-1 block text-[10px] text-[#64748b]">
                    Pengali ketahanan boss naga
                  </span>
                </label>

                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3">
                  <span className="mb-1 block text-[11px] font-semibold text-[#6ee7b7]">
                    HP Umar (×)
                  </span>
                  <input
                    type="number"
                    min={0.25}
                    max={10}
                    step={0.05}
                    value={gameConfig.playerHpMult}
                    onChange={(e) => updateGameField('playerHpMult', Number(e.target.value))}
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-sm font-semibold text-white tabular-nums focus:border-[#34d399] focus:outline-none"
                  />
                </label>

                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3">
                  <span className="mb-1 block text-[11px] font-semibold text-[#6ee7b7]">
                    Damage Umar (×)
                  </span>
                  <input
                    type="number"
                    min={0.25}
                    max={10}
                    step={0.05}
                    value={gameConfig.playerDamageMult}
                    onChange={(e) => updateGameField('playerDamageMult', Number(e.target.value))}
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-sm font-semibold text-white tabular-nums focus:border-[#34d399] focus:outline-none"
                  />
                </label>

                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3">
                  <span className="mb-1 block text-[11px] font-semibold text-[#fca5a5]">
                    HP Musuh Cyborg (×)
                  </span>
                  <input
                    type="number"
                    min={0.25}
                    max={10}
                    step={0.05}
                    value={gameConfig.enemyHpMult}
                    onChange={(e) => updateGameField('enemyHpMult', Number(e.target.value))}
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-sm font-semibold text-white tabular-nums focus:border-[#f87171] focus:outline-none"
                  />
                </label>

                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3">
                  <span className="mb-1 block text-[11px] font-semibold text-[#fca5a5]">
                    Damage Musuh Cyborg (×)
                  </span>
                  <input
                    type="number"
                    min={0.25}
                    max={10}
                    step={0.05}
                    value={gameConfig.enemyDamageMult}
                    onChange={(e) => updateGameField('enemyDamageMult', Number(e.target.value))}
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-sm font-semibold text-white tabular-nums focus:border-[#f87171] focus:outline-none"
                  />
                </label>
              </div>

              {/* Maintenance Mode + Live Announcement */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                <div
                  className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 ${
                    gameConfig.maintenanceMode
                      ? 'border-[#f59e0b]/60 bg-[#451a03]/55'
                      : 'border-white/10 bg-[#0b1220]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <Wrench
                      className={`mt-0.5 h-5 w-5 shrink-0 ${
                        gameConfig.maintenanceMode ? 'text-[#fbbf24]' : 'text-[#94a3b8]'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-[#fef3c7]">
                        Perawatan: {gameConfig.maintenanceMode ? 'ON' : 'OFF'}
                      </p>
                      <p className="text-[10px] text-[#cbd5e1]">
                        Saat ON, pemain melihat layar maintenance. Admin tetap bisa masuk.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={gameConfig.maintenanceMode}
                    onClick={() => updateGameField('maintenanceMode', !gameConfig.maintenanceMode)}
                    className={`shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold ${
                      gameConfig.maintenanceMode
                        ? 'border-[#fbbf24] bg-[#f59e0b] text-[#141a24]'
                        : 'border-white/20 bg-[#1e293b] text-[#cbd5e1] hover:border-[#f5c451]'
                    }`}
                  >
                    {gameConfig.maintenanceMode ? 'ON' : 'OFF'}
                  </button>
                </div>

                <label className="rounded-lg border border-white/10 bg-[#0b1220] p-3.5 lg:col-span-2">
                  <span className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#fde68a]">
                    <Megaphone className="h-3.5 w-3.5 text-[#38bdf8]" />
                    <span>Pengumuman Live (tampil di layar semua pemain)</span>
                  </span>
                  <input
                    type="text"
                    maxLength={240}
                    value={gameConfig.liveAnnouncement}
                    onChange={(e) => updateGameField('liveAnnouncement', e.target.value)}
                    placeholder="Kosongkan jika tidak ada pengumuman..."
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-3 py-2 text-xs text-white placeholder:text-[#64748b] focus:border-[#38bdf8] focus:outline-none"
                  />
                </label>
              </div>

              {/* Pengaturan 4 Senjata */}
              <div className="rounded-xl border border-[#d9a441]/30 bg-[#0b1220] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#fde68a]">Pengaturan 4 Senjata</h4>
                    <p className="text-[11px] text-[#94a3b8]">
                      Atur nama, damage, cooldown, dan jarak/kecepatan tanpa mengubah sprite maupun hitbox.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleResetOneWeapon(weaponTab)}
                      className="cursor-pointer rounded-md border border-white/15 bg-[#162138] px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-[#f5c451]"
                    >
                      Reset Senjata Ini
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAllWeapons}
                      className="cursor-pointer rounded-md border border-[#f59e0b]/40 bg-[#451a03]/55 px-2.5 py-1 text-[11px] font-semibold text-[#fde68a] hover:border-[#fbbf24]"
                    >
                      Reset Semua
                    </button>
                  </div>
                </div>

                {/* Weapon sub-tabs */}
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {WEAPON_META.map((wm) => (
                    <button
                      key={wm.key}
                      type="button"
                      onClick={() => setWeaponTab(wm.key)}
                      className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                        weaponTab === wm.key
                          ? 'border-[#f5c451] bg-[#f5c451] text-[#141a24]'
                          : 'border-white/10 bg-[#141f36] text-[#cbd5e1] hover:border-[#d9a441]/50'
                      }`}
                    >
                      {wm.tabLabel}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label>
                    <span className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]">
                      Nama Senjata
                    </span>
                    <input
                      type="text"
                      maxLength={40}
                      value={activeWeapon.name}
                      onChange={(e) => updateWeaponField(weaponTab, 'name', e.target.value)}
                      className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-xs text-white focus:border-[#f5c451] focus:outline-none"
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]">
                      Damage Dasar
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      value={activeWeapon.damage}
                      onChange={(e) =>
                        updateWeaponField(weaponTab, 'damage', Number(e.target.value))
                      }
                      className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-xs font-semibold text-white tabular-nums focus:border-[#f5c451] focus:outline-none"
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]">
                      Cooldown (detik)
                    </span>
                    <input
                      type="number"
                      min={0.05}
                      max={5}
                      step={0.01}
                      value={activeWeapon.cooldown}
                      onChange={(e) =>
                        updateWeaponField(weaponTab, 'cooldown', Number(e.target.value))
                      }
                      className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-xs font-semibold text-white tabular-nums focus:border-[#f5c451] focus:outline-none"
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]">
                      {activeWeaponMeta.rangeLabel}
                    </span>
                    <input
                      type="number"
                      min={0.5}
                      max={120}
                      step={0.1}
                      value={activeWeapon.rangeOrSpeed}
                      onChange={(e) =>
                        updateWeaponField(weaponTab, 'rangeOrSpeed', Number(e.target.value))
                      }
                      className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-xs font-semibold text-white tabular-nums focus:border-[#f5c451] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="mt-3 block">
                  <span className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]">
                    Deskripsi Singkat
                  </span>
                  <input
                    type="text"
                    maxLength={160}
                    value={activeWeapon.description}
                    onChange={(e) => updateWeaponField(weaponTab, 'description', e.target.value)}
                    className="w-full rounded-md border border-white/15 bg-[#111b2e] px-2.5 py-1.5 text-xs text-white focus:border-[#f5c451] focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                <span className="text-[11px] text-[#94a3b8]">
                  {gameDirty
                    ? 'Ada perubahan yang belum disimpan.'
                    : 'Pengaturan sinkron dengan server.'}
                </span>
                <button
                  type="submit"
                  disabled={busyId === 'game'}
                  className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#10b981] px-5 py-2.5 text-xs font-bold text-[#052e16] hover:bg-[#34d399] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {busyId === 'game' ? 'Menyimpan...' : 'Simpan Pengaturan Game'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* ============ TAB 2: REKENING & WA ============ */}
          {tab === 'payment' && (
            <form onSubmit={handleSavePaymentSettings} className="max-w-2xl space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#fde68a]">
                  Rekening Pembayaran & WhatsApp Admin
                </h3>
                <p className="text-[11px] text-[#94a3b8]">
                  Data ini otomatis tampil di jendela aktivasi / pembelian lisensi semua pemain.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label>
                  <span className="mb-1 block text-xs font-semibold text-[#fde68a]">
                    Nama Bank / E-Wallet
                  </span>
                  <input
                    type="text"
                    maxLength={60}
                    value={paymentSettings.bankName}
                    onChange={(e) => {
                      setPaymentDirty(true);
                      setPaymentSettings({ ...paymentSettings, bankName: e.target.value });
                    }}
                    placeholder="BSI / Dana / OVO / BCA"
                    className="w-full rounded-lg border border-white/15 bg-[#0b1220] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                  />
                </label>

                <label>
                  <span className="mb-1 block text-xs font-semibold text-[#fde68a]">
                    Nomor Rekening / E-Wallet
                  </span>
                  <input
                    type="text"
                    maxLength={40}
                    value={paymentSettings.accountNumber}
                    onChange={(e) => {
                      setPaymentDirty(true);
                      setPaymentSettings({ ...paymentSettings, accountNumber: e.target.value });
                    }}
                    placeholder="7345927586"
                    className="w-full rounded-lg border border-white/15 bg-[#0b1220] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#f5c451] focus:outline-none"
                  />
                </label>

                <label>
                  <span className="mb-1 block text-xs font-semibold text-[#fde68a]">
                    Atas Nama Rekening
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    value={paymentSettings.accountHolder}
                    onChange={(e) => {
                      setPaymentDirty(true);
                      setPaymentSettings({ ...paymentSettings, accountHolder: e.target.value });
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#0b1220] px-3.5 py-2.5 text-sm text-white focus:border-[#f5c451] focus:outline-none"
                  />
                </label>

                <label>
                  <span className="mb-1 block text-xs font-semibold text-[#fde68a]">
                    Harga Lisensi (Rp)
                  </span>
                  <input
                    type="number"
                    min={1000}
                    max={10000000}
                    step={500}
                    value={paymentSettings.priceIdr}
                    onChange={(e) => {
                      setPaymentDirty(true);
                      setPaymentSettings({
                        ...paymentSettings,
                        priceIdr: Number(e.target.value),
                      });
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#0b1220] px-3.5 py-2.5 text-sm font-semibold text-white tabular-nums focus:border-[#f5c451] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#fde68a]">
                  Nomor WhatsApp Admin (format 628... atau 08...)
                </span>
                <input
                  type="text"
                  maxLength={24}
                  value={paymentSettings.whatsapp}
                  onChange={(e) => {
                    setPaymentDirty(true);
                    setPaymentSettings({ ...paymentSettings, whatsapp: e.target.value });
                  }}
                  placeholder="62812xxxxxxxx"
                  className="w-full rounded-lg border border-white/15 bg-[#0b1220] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#f5c451] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#fde68a]">
                  Template Pesan Otomatis WhatsApp (dari Pembeli ke Admin)
                </span>
                <textarea
                  rows={6}
                  maxLength={800}
                  value={paymentSettings.waTemplate ?? DEFAULT_WA_TEMPLATE}
                  onChange={(e) => {
                    setPaymentDirty(true);
                    setPaymentSettings({ ...paymentSettings, waTemplate: e.target.value });
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#0b1220] px-3.5 py-2.5 text-xs leading-relaxed text-white focus:border-[#f5c451] focus:outline-none"
                />
                <span className="mt-1 block text-[10px] text-[#94a3b8]">
                  Variabel otomatis: <span className="font-mono text-[#fde68a]">{'{orderId}'}</span>,{' '}
                  <span className="font-mono text-[#fde68a]">{'{nominal}'}</span>,{' '}
                  <span className="font-mono text-[#fde68a]">{'{bank}'}</span>,{' '}
                  <span className="font-mono text-[#fde68a]">{'{nama}'}</span>,{' '}
                  <span className="font-mono text-[#fde68a]">{'{wa}'}</span>,{' '}
                  <span className="font-mono text-[#fde68a]">{'{catatan}'}</span>
                </span>
              </label>

              <button
                type="submit"
                disabled={busyId === 'payment'}
                className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#f5c451] px-5 py-2.5 text-xs font-bold text-[#141a24] hover:bg-[#fde073] disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{busyId === 'payment' ? 'Menyimpan...' : 'Simpan Rekening & WA'}</span>
              </button>
            </form>
          )}

          {/* ============ TAB 3: KODE AKTIVASI ============ */}
          {tab === 'codes' && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateManual}
                className="rounded-xl border border-[#d9a441]/30 bg-[#0b1220] p-4"
              >
                <h3 className="mb-2 text-xs font-bold text-[#fde68a]">
                  Buat Kode Aktivasi Baru (1 Kode = 1 Perangkat)
                </h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    maxLength={80}
                    value={manualBuyer}
                    onChange={(e) => setManualBuyer(e.target.value)}
                    placeholder="Nama pemesan / pembeli"
                    className="min-w-[180px] flex-1 rounded-lg border border-white/15 bg-[#111b2e] px-3 py-2 text-xs text-white focus:border-[#f5c451] focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={32}
                    value={manualCustomCode}
                    onChange={(e) =>
                      setManualCustomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))
                    }
                    placeholder="Kode kustom (opsional, 8–32 karakter)"
                    className="min-w-[200px] flex-1 rounded-lg border border-white/15 bg-[#111b2e] px-3 py-2 font-mono text-xs text-white placeholder:font-sans focus:border-[#f5c451] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'manual'}
                    className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#10b981] px-4 py-2 text-xs font-bold text-[#052e16] hover:bg-[#34d399] disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{busyId === 'manual' ? 'Membuat...' : 'Buat Kode'}</span>
                  </button>
                </div>
                <p className="mt-1.5 text-[10px] text-[#94a3b8]">
                  Kosongkan kolom kode kustom untuk membuat kode acak otomatis (contoh: JUZ30-ABCD-1234).
                </p>
              </form>

              <div className="space-y-2">
                {licenses.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#94a3b8]">
                    Belum ada kode aktivasi diterbitkan.
                  </p>
                ) : (
                  licenses.map((lic) => {
                    const statusBadge =
                      lic.status === 'unused'
                        ? {
                            label: 'Tersedia',
                            cls: 'border-[#10b981]/45 bg-[#06322b] text-[#6ee7b7]',
                          }
                        : lic.status === 'bound'
                        ? {
                            label: 'Terpakai',
                            cls: 'border-[#38bdf8]/45 bg-[#082f49] text-[#7dd3fc]',
                          }
                        : {
                            label: 'Dicabut',
                            cls: 'border-[#ef4444]/45 bg-[#450a0a] text-[#fca5a5]',
                          };

                    return (
                      <div
                        key={lic.code}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0b1220] px-4 py-3"
                      >
                        <div className="min-w-[200px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold tracking-wider text-[#fef3c7]">
                              {lic.code}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-[#94a3b8]">
                            Pemesan: <span className="text-[#e2e8f0]">{lic.buyerName}</span>
                            {lic.status === 'bound' && (
                              <> · Perangkat: {lic.boundDeviceLabel || 'Perangkat Pembeli'}</>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => copyText(lic.code, `lic-${lic.code}`)}
                            className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-[#162138] px-2.5 py-1.5 text-[11px] font-semibold text-[#fde68a] hover:border-[#f5c451]"
                          >
                            {copiedKey === `lic-${lic.code}` ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#34d399]" />
                                <span>Disalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Salin Kode</span>
                              </>
                            )}
                          </button>

                          {lic.status !== 'revoked' ? (
                            <button
                              type="button"
                              disabled={busyId === lic.code}
                              onClick={() => handleRevoke(lic.code)}
                              className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#ef4444]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#fca5a5] hover:bg-[#7f1d1d]/30 disabled:opacity-50"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Cabut</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === lic.code}
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'license',
                                  id: lic.code,
                                  label: lic.code,
                                })
                              }
                              className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#f87171]/40 bg-[#7f1d1d]/25 px-2.5 py-1.5 text-[11px] font-semibold text-[#fca5a5] hover:bg-[#7f1d1d]/45 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ============ TAB 4: PESANAN LIVE ============ */}
          {tab === 'orders' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#fde68a]">Daftar Pesanan Masuk (Live)</h3>
                  <p className="text-[11px] text-[#94a3b8]">
                    Pesanan baru dari pemain otomatis muncul di sini tanpa perlu refresh.
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-[#cbd5e1]">
                  Menunggu verifikasi:{' '}
                  <span className="font-bold text-[#fde68a] tabular-nums">{pendingOrdersCount}</span>
                </span>
              </div>

              {orders.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#94a3b8]">
                  Belum ada pesanan masuk dari pemain.
                </p>
              ) : (
                orders.map((o) => {
                  const waReplyHref = buildSafeWaReplyHref(o);
                  const statusMeta =
                    o.status === 'pending'
                      ? {
                          label: 'Menunggu',
                          cls: 'border-[#f59e0b]/50 bg-[#451a03] text-[#fde68a]',
                        }
                      : o.status === 'approved'
                      ? {
                          label: 'Terverifikasi',
                          cls: 'border-[#10b981]/50 bg-[#06322b] text-[#6ee7b7]',
                        }
                      : {
                          label: 'Ditolak',
                          cls: 'border-[#ef4444]/50 bg-[#450a0a] text-[#fca5a5]',
                        };

                  return (
                    <div
                      key={o.id}
                      className="rounded-xl border border-white/10 bg-[#0b1220] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-[220px] flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#fef3c7]">{o.buyerName}</span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusMeta.cls}`}
                            >
                              {statusMeta.label}
                            </span>
                            <span className="text-xs font-bold text-[#fde68a] tabular-nums">
                              Rp {Number(o.amount || 0).toLocaleString('id-ID')}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#cbd5e1]">
                            <span>WA: {o.buyerContact}</span>
                            <span>Waktu: {formatOrderTime(o)}</span>
                            <span>
                              ID: <span className="font-mono text-[#94a3b8]">{o.id}</span>
                            </span>
                          </div>

                          <div className="text-[11px] text-[#94a3b8]">
                            Perangkat: {o.deviceLabel}
                            {o.transferRef && <> · Bukti/Catatan: {o.transferRef}</>}
                          </div>

                          {o.licenseCode && (
                            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-bold text-[#6ee7b7]">
                              <span>
                                Kode: <span className="font-mono">{o.licenseCode}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => copyText(o.licenseCode, `ord-${o.id}`)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#10b981]/35 bg-[#06322b] px-2 py-0.5 text-[10px] text-[#a7f3d0] hover:border-[#34d399]"
                              >
                                {copiedKey === `ord-${o.id}` ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    <span>Disalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Salin</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {o.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busyId === o.id}
                              onClick={() => handleApproveOrder(o)}
                              className="cursor-pointer rounded-lg bg-[#10b981] px-3 py-2 text-[11px] font-bold text-[#052e16] hover:bg-[#34d399] disabled:opacity-50"
                            >
                              {busyId === o.id ? 'Memproses...' : 'Verifikasi & Buat Kode'}
                            </button>
                          )}

                          {waReplyHref && (
                            <a
                              href={waReplyHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#10b981]/55 bg-[#064e3b] px-3 py-2 text-[11px] font-bold text-[#a7f3d0] hover:bg-[#047857]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Balas ke WA & Kirim Kode</span>
                            </a>
                          )}

                          {o.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busyId === o.id}
                              onClick={() => handleRejectOrder(o.id)}
                              className="cursor-pointer rounded-lg border border-[#f59e0b]/40 px-2.5 py-2 text-[11px] font-semibold text-[#fde68a] hover:bg-[#451a03]/60 disabled:opacity-50"
                            >
                              Tolak
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() =>
                              setConfirmDelete({
                                kind: 'order',
                                id: o.id,
                                label: `${o.buyerName} (${o.id})`,
                              })
                            }
                            className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#ef4444]/40 bg-[#450a0a]/40 px-2.5 py-2 text-[11px] font-semibold text-[#fca5a5] hover:bg-[#7f1d1d]/45 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation dialog for permanent delete */}
      {confirmDelete && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#04070d]/82 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-[#f87171]/45 bg-[#121a2d] p-5 shadow-2xl">
            <h3 className="font-display text-base font-bold text-[#fde68a]">
              {confirmDelete.kind === 'license' ? 'Hapus Kode Permanen' : 'Hapus Pesanan'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#e2e8f0]">
              Yakin ingin menghapus permanen{' '}
              <span className="font-mono font-bold text-[#fca5a5]">{confirmDelete.label}</span>?
              Data yang sudah dihapus tidak dapat dipulihkan.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={() => setConfirmDelete(null)}
                className="cursor-pointer rounded-lg border border-white/15 bg-[#1e293b] px-4 py-2 text-xs font-semibold text-[#cbd5e1] hover:border-white/30 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={handleExecuteDelete}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#f87171]/60 bg-[#991b1b]/85 px-4 py-2 text-xs font-bold text-[#fee2e2] hover:bg-[#b91c1c] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{busyId === confirmDelete.id ? 'Menghapus...' : 'Hapus Permanen'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
