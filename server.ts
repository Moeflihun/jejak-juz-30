import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Simple in-memory rate limiter for admin passcode verification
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

  // Default tight JSON body limit for all endpoints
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
