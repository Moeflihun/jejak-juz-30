import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Allowed audio MIME types for recitation grading
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
]);

function normalizeAudioMime(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const base = raw.split(';')[0]?.trim().toLowerCase() ?? '';
  if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/mp3') return 'audio/mpeg';
  return ALLOWED_AUDIO_MIMES.has(base) ? base : null;
}

function splitArabicWordsServer(text: string): string[] {
  return text
    .replace(/[\u06DD\u06DE\u06D6-\u06DC]/g, '')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

function clampScore(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function passedFallbackSummary(makhroj: number, tajwid: number, overall: number): string {
  if (overall >= 78 && makhroj >= 75 && tajwid >= 75) {
    return 'Bacaan sudah baik sesuai makhroj dan tajwid.';
  }
  if (makhroj < 75 && tajwid < 75) {
    return 'Perbaiki pelafalan huruf (makhroj) dan hukum tajwid sebelum lanjut.';
  }
  if (makhroj < 75) {
    return 'Perjelas makhroj beberapa huruf yang masih tertukar.';
  }
  return 'Perhatikan panjang mad, dengung, dan hukum tajwid.';
}

let cachedAi: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const key = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!key) return null;
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

// Server-side admin passcode verification (never exposed to client bundle)
let claimedSalt: string | null = null;
let claimedHashHex: string | null = null;
const activeAdminSessions = new Set<string>();

function hashPasscode(passcode: string, salt: string): Buffer {
  return crypto.scryptSync(passcode, salt, 64);
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_ACCESS_CODE ?? '').trim();
}

function isAdminPasscodeConfigured(): boolean {
  return getEnvPasscode().length > 0 || (claimedSalt !== null && claimedHashHex !== null);
}

function verifyPasscode(candidate: string): boolean {
  if (typeof candidate !== 'string' || candidate.length < 4 || candidate.length > 64) {
    return false;
  }
  const envCode = getEnvPasscode();
  if (envCode.length > 0) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envCode).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (claimedSalt && claimedHashHex) {
    const candidateBuf = hashPasscode(candidate, claimedSalt);
    const storedBuf = Buffer.from(claimedHashHex, 'hex');
    if (candidateBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(candidateBuf, storedBuf);
  }
  return false;
}

function issueAdminSession(): string {
  const token = crypto.randomBytes(24).toString('hex');
  activeAdminSessions.add(token);
  return token;
}

const TAJWID_SYSTEM_INSTRUCTION = `Anda adalah guru Al-Qur'an (ustadz) berpengalaman yang menguasai makharijul huruf dan ilmu tajwid riwayat Hafsh 'an 'Ashim.
Tugas Anda: mendengarkan rekaman suara siswa secara teliti dan membandingkannya dengan ayat Al-Qur'an target.

Kriteria penilaian WAJIB ketat namun adil untuk pelajar Indonesia:
1. Makharijul huruf (makhrojScore 0-100):
   - Periksa ketat pembedaan huruf yang sering tertukar oleh penutur Indonesia: ص/س, ض/د, ط/ت, ظ/ذ/ز, ق/ك, ح/ه, ع/ء, غ/خ, ث/س, ش/س, ر (tafkhim/tarqiq).
   - Beri nilai < 75 bila ada huruf yang berubah bunyinya sehingga keluar dari makhroj aslinya atau berubah makna.
2. Ilmu tajwid (tajwidScore 0-100):
   - Periksa panjang mad (mad thabi'i 2 harakat, mad wajib/jaiz/lazim 4-6 harakat, mad aridh lissukun di akhir ayat).
   - Periksa ghunnah (nun/mim bertasydid dengung 2 harakat), idgham, ikhfa, iqlab, qalqalah (ب ج د ط ق sukun memantul), tasydid/syaddah, dan ketepatan harakat (fathah/kasrah/dhammah/sukun).
   - Periksa waqaf di akhir ayat (tidak menambah/menghilangkan harakat yang salah).
3. Penolakan tegas (criticalError = true, passed = false):
   - Audio hening, terlalu pelan, hanya bising, bukan bahasa Arab, berisi ucapan bahasa Indonesia, kata penting terlewat/ditambah, atau salah ayat.
   - Jangan meluluskan jika rekaman tidak selesai sampai akhir ayat.
4. Kelulusan:
   - Set passed = true HANYA bila seluruh ayat terbaca, criticalError = false, makhrojScore >= 75, tajwidScore >= 75, dan overallScore >= 78.
5. Bahasa umpan balik:
   - Seluruh summaryId dan issues[].note WAJIB berbahasa Indonesia singkat, jelas, sopan, dan langsung menyebutkan bagian yang perlu diperbaiki (maksimal 4 item issues).
   - matchedWordIndices berisi indeks berbasis 0 kata pada daftar target yang dilafalkan dengan makhroj dan tajwid yang sudah tepat.
   - heardArabic berisi transkripsi Arab apa adanya dari suara yang terdengar.`;

const TAJWID_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    heardArabic: {
      type: 'string',
      description: 'Transkripsi Arab apa adanya dari rekaman suara pemain.',
    },
    makhrojScore: {
      type: 'integer',
      description: 'Skor ketepatan makharijul huruf (0-100).',
    },
    tajwidScore: {
      type: 'integer',
      description: 'Skor ketepatan tajwid, mad, ghunnah, qalqalah, dan harakat (0-100).',
    },
    overallScore: {
      type: 'integer',
      description: 'Skor keseluruhan bacaan (0-100).',
    },
    criticalError: {
      type: 'boolean',
      description: 'true jika audio hening, bising, salah ayat, kata terlewat, atau bukan bacaan Arab.',
    },
    passed: {
      type: 'boolean',
      description: 'true hanya jika bacaan selesai dan memenuhi standar makhroj serta tajwid.',
    },
    matchedWordIndices: {
      type: 'array',
      items: { type: 'integer' },
      description: 'Daftar indeks kata (0-based) yang dilafalkan tepat makhroj dan tajwidnya.',
    },
    summaryId: {
      type: 'string',
      description: 'Ringkasan 1 kalimat singkat dalam Bahasa Indonesia.',
    },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          word: { type: 'string', description: 'Potongan kata Arab yang perlu diperbaiki.' },
          category: {
            type: 'string',
            description: 'Salah satu dari: makhroj, tajwid, harakat, mad, lafal.',
          },
          note: { type: 'string', description: 'Arahan koreksi singkat dalam Bahasa Indonesia.' },
        },
        required: ['word', 'category', 'note'],
      },
      description: 'Maksimal 4 catatan koreksi paling penting.',
    },
  },
  required: [
    'heardArabic',
    'makhrojScore',
    'tajwidScore',
    'overallScore',
    'criticalError',
    'passed',
    'matchedWordIndices',
    'summaryId',
    'issues',
  ],
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Simple in-memory rate limiters
  const attemptMap = new Map<string, { count: number; resetAt: number }>();
  const checkRateLimit = (ip: string): boolean => {
    const now = Date.now();
    const entry = attemptMap.get(ip);
    if (!entry || now > entry.resetAt) {
      attemptMap.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= 12) return false;
    entry.count += 1;
    return true;
  };

  const tajwidLimitMap = new Map<string, { count: number; resetAt: number }>();
  const checkTajwidRateLimit = (ip: string): boolean => {
    const now = Date.now();
    const entry = tajwidLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
      tajwidLimitMap.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= 25) return false;
    entry.count += 1;
    return true;
  };

  // Route-scoped higher body limit solely for recitation audio evaluation
  app.post('/api/evaluate-tajwid', express.json({ limit: '6mb' }), async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkTajwidRateLimit(ip)) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak penilaian dalam 1 menit. Tunggu sebentar lalu coba lagi.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'Layanan penilai makhroj & tajwid belum dikonfigurasi (GEMINI_API_KEY belum tersedia).',
      });
      return;
    }

    const targetArabic = typeof req.body?.targetArabic === 'string' ? req.body.targetArabic.trim() : '';
    const audioBase64Raw = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const audioBase64 = audioBase64Raw.replace(/^data:[^;]+;base64,/, '');
    const mimeType = normalizeAudioMime(req.body?.mimeType);
    const surahName = typeof req.body?.surahName === 'string' ? req.body.surahName.trim().slice(0, 80) : '';
    const ayatNumber = Number.isFinite(Number(req.body?.ayatNumber)) ? Number(req.body.ayatNumber) : 0;

    if (!targetArabic || targetArabic.length > 1200) {
      res.status(400).json({ ok: false, error: 'Teks ayat target tidak valid.' });
      return;
    }
    if (!audioBase64 || audioBase64.length < 200 || audioBase64.length > 5_200_000) {
      res.status(400).json({
        ok: false,
        error: 'Rekaman suara terlalu pendek atau terlalu besar. Ulangi pembacaan ayat.',
      });
      return;
    }
    if (!mimeType) {
      res.status(400).json({ ok: false, error: 'Format audio mikrofon tidak didukung.' });
      return;
    }

    const targetWords = splitArabicWordsServer(targetArabic);
    if (targetWords.length === 0) {
      res.status(400).json({ ok: false, error: 'Ayat target kosong.' });
      return;
    }

    const indexedWordsText = targetWords.map((w, i) => `${i}: ${w}`).join(' | ');
    const prompt = [
      surahName ? `Surah: ${surahName}${ayatNumber > 0 ? ` Ayat ${ayatNumber}` : ''}` : '',
      `Teks ayat target (Utsmani): ${targetArabic}`,
      `Indeks kata target (0-based): ${indexedWordsText}`,
      'Nilai rekaman audio berikut secara ketat sesuai makharijul huruf dan tajwid.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const candidateModels = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;
      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
      let lastErr: unknown = null;

      for (let i = 0; i < candidateModels.length; i++) {
        const modelName = candidateModels[i];
        try {
          interaction = await ai.interactions.create({
            model: modelName,
            store: false,
            system_instruction: TAJWID_SYSTEM_INSTRUCTION,
            generation_config: { thinking_level: 'minimal' },
            input: [
              {
                type: 'audio',
                mime_type: mimeType,
                data: audioBase64,
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: TAJWID_RESPONSE_SCHEMA,
            },
          });
          break;
        } catch (modelErr: unknown) {
          lastErr = modelErr;
          const mStatus = (modelErr as { status?: number })?.status;
          const mMsg = modelErr instanceof Error ? modelErr.message : String(modelErr);
          const isModelUnsupported =
            mStatus === 404 ||
            (mStatus === 400 && /model|audio|modality|unsupported|not found/i.test(mMsg));
          if (i < candidateModels.length - 1 && isModelUnsupported) {
            continue;
          }
          throw modelErr;
        }
      }

      if (!interaction) {
        throw lastErr ?? new Error('No model interaction returned');
      }

      const rawText = interaction.output_text?.trim() ?? '';
      if (!rawText) {
        res.status(502).json({
          ok: false,
          error: 'Penilai tidak mengembalikan hasil. Silakan rekam ulang ayat dengan lebih jelas.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        heardArabic?: unknown;
        makhrojScore?: unknown;
        tajwidScore?: unknown;
        overallScore?: unknown;
        criticalError?: unknown;
        passed?: unknown;
        matchedWordIndices?: unknown;
        summaryId?: unknown;
        issues?: unknown;
      };

      const heardArabic = typeof parsed.heardArabic === 'string' ? parsed.heardArabic.trim() : '';
      const makhrojScore = clampScore(parsed.makhrojScore);
      const tajwidScore = clampScore(parsed.tajwidScore);
      const overallScore = clampScore(parsed.overallScore);
      const criticalError = Boolean(parsed.criticalError);

      const rawIndices = Array.isArray(parsed.matchedWordIndices) ? parsed.matchedWordIndices : [];
      const matchedWordIndices = Array.from(
        new Set(
          rawIndices
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n >= 0 && n < targetWords.length)
        )
      ).sort((a, b) => a - b);

      const allowedCategories = new Set(['makhroj', 'tajwid', 'harakat', 'mad', 'lafal']);
      const rawIssues = Array.isArray(parsed.issues) ? parsed.issues : [];
      const issues = rawIssues
        .slice(0, 4)
        .map((it) => {
          const item = (it ?? {}) as Record<string, unknown>;
          const word = typeof item.word === 'string' ? item.word.trim().slice(0, 60) : '';
          const catRaw = typeof item.category === 'string' ? item.category.trim().toLowerCase() : 'tajwid';
          const category = allowedCategories.has(catRaw) ? catRaw : 'tajwid';
          const note = typeof item.note === 'string' ? item.note.trim().slice(0, 160) : '';
          return { word, category, note };
        })
        .filter((it) => it.note.length > 0);

      const summaryId =
        typeof parsed.summaryId === 'string' && parsed.summaryId.trim().length > 0
          ? parsed.summaryId.trim().slice(0, 220)
          : passedFallbackSummary(makhrojScore, tajwidScore, overallScore);

      // Server-authoritative pass threshold enforcement
      const minMatched = Math.ceil(targetWords.length * 0.8);
      const passed =
        Boolean(parsed.passed) &&
        !criticalError &&
        heardArabic.length > 0 &&
        makhrojScore >= 75 &&
        tajwidScore >= 75 &&
        overallScore >= 78 &&
        matchedWordIndices.length >= minMatched;

      res.json({
        ok: true,
        result: {
          heardArabic,
          makhrojScore,
          tajwidScore,
          overallScore,
          criticalError,
          passed,
          matchedWordIndices,
          summaryId,
          issues,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const statusHint = (err as { status?: number })?.status;
      if (statusHint === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
        console.warn('evaluate-tajwid quota exceeded (429)');
        res.status(429).json({
          ok: false,
          code: 'QUOTA_EXCEEDED',
          error:
            'Kuota harian penilai suara sedang penuh. Lanjutkan sementara lewat tombol Susun, atau tingkatkan paket API di Settings > Secrets.',
        });
        return;
      }
      console.error('evaluate-tajwid error:', statusHint, msg);
      if (statusHint === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
        res.status(502).json({
          ok: false,
          error: 'Kunci API penilai suara tidak aktif. Periksa pengaturan di Settings > Secrets.',
        });
        return;
      }
      res.status(502).json({
        ok: false,
        error: 'Gagal menilai rekaman suara. Pastikan koneksi stabil lalu coba rekam ulang.',
      });
    }
  });

  // Default tight JSON body limit for all remaining endpoints
  app.use(express.json({ limit: '16kb' }));

  // Public authoritative server clock for tamper-resistant 24-hour trial expiry checks
  app.get('/api/time', (_req: Request, res: Response) => {
    res.json({ nowMs: Date.now() });
  });

  // Public status check: whether admin passcode is configured
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    res.json({
      configured: isAdminPasscodeConfigured(),
      envManaged: getEnvPasscode().length > 0,
    });
  });

  // One-time first-run setup when ADMIN_ACCESS_CODE env secret is not set yet
  app.post('/api/admin/setup-code', (req: Request, res: Response) => {
    if (isAdminPasscodeConfigured()) {
      res.status(409).json({
        ok: false,
        error: 'Kode admin sudah aktif. Silakan masukkan kode admin yang sudah terdaftar.',
      });
      return;
    }
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (code.length < 6 || code.length > 48) {
      res.status(400).json({
        ok: false,
        error: 'Kode admin minimal 6 karakter dan maksimal 48 karakter.',
      });
      return;
    }
    claimedSalt = crypto.randomBytes(16).toString('hex');
    claimedHashHex = hashPasscode(code, claimedSalt).toString('hex');
    const token = issueAdminSession();
    res.json({ ok: true, token });
  });

  // Verify admin access code (returns short-lived Bearer token held in memory)
  app.post('/api/admin/verify-code', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi.',
      });
      return;
    }
    if (!isAdminPasscodeConfigured()) {
      res.status(403).json({
        ok: false,
        needsSetup: true,
        error: 'Kode admin belum diatur. Atur ADMIN_ACCESS_CODE di Secrets atau gunakan klaim awal di Panel Admin.',
      });
      return;
    }
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!verifyPasscode(code)) {
      res.status(401).json({
        ok: false,
        error: 'Kode akses tidak valid.',
      });
      return;
    }
    const token = issueAdminSession();
    res.json({ ok: true, token });
  });

  // Check in-memory admin session token validity
  app.get('/api/admin/session', (req: Request, res: Response) => {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token || !activeAdminSessions.has(token)) {
      res.status(401).json({ ok: false });
      return;
    }
    res.json({ ok: true });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jejak Juz 30 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
