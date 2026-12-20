import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response } from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_EMAIL_SENDS_PER_WINDOW = 5;
const MAX_IP_SENDS_PER_WINDOW = 20;
const MAX_VERIFY_ATTEMPTS = 5;
const TICKET_TTL_MS = 15 * 60 * 1000;

const SERVER_SECRET = process.env.OTP_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

interface OtpRecord {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const otpStore = new Map<string, OtpRecord>();
const emailRateLimits = new Map<string, RateBucket>();
const ipRateLimits = new Map<string, RateBucket>();
const verifiedTickets = new Map<string, { email: string; expiresAt: number }>();

function hashOtp(email: string, code: string): string {
  return crypto
    .createHmac('sha256', SERVER_SECRET)
    .update(`${email}:${code}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

function consumeRateLimit(map: Map<string, RateBucket>, key: string, max: number): boolean {
  const now = Date.now();
  const bucket = map.get(key);
  if (!bucket || now >= bucket.resetAt) {
    map.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= max) return false;
  bucket.count += 1;
  return true;
}

function getEmailProvider(): 'resend' | 'smtp' | null {
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) {
    return 'resend';
  }
  if (
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  ) {
    return 'smtp';
  }
  return null;
}

async function sendVerificationEmail(toEmail: string, code: string): Promise<void> {
  const provider = getEmailProvider();
  const subject = `${code} is your verification code`;
  const textBody = `Your 6-digit verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request it, you can ignore this email.`;
  const htmlBody = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;background:#000000;color:#ffffff;padding:32px;border-radius:16px;max-width:420px;margin:0 auto;">
      <h2 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#ffffff;">Messages Verification</h2>
      <p style="margin:0 0 20px;font-size:14px;color:#a1a1a6;line-height:1.5;">Enter this 6-digit code in the app to verify your email address:</p>
      <div style="background:#161618;border:1px solid #2c2c2e;border-radius:12px;padding:18px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#1c85ff;">${code}</div>
      <p style="margin:20px 0 0;font-size:12px;color:#6e6e73;">This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>
    </div>
  `;

  if (provider === 'resend') {
    const fromAddr = process.env.EMAIL_FROM?.trim() || 'onboarding@resend.dev';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('Resend API error:', resp.status, errText.slice(0, 300));
      throw new Error('Email provider rejected the request. Check RESEND_API_KEY and EMAIL_FROM.');
    }
    return;
  }

  if (provider === 'smtp') {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = port === 465;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });
    const fromAddr = process.env.EMAIL_FROM?.trim() || process.env.SMTP_USER!.trim();
    await transporter.sendMail({
      from: fromAddr,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return;
  }

  throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
}

// Periodic cleanup of expired OTPs, tickets, and rate buckets
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of otpStore) {
    if (now >= v.expiresAt) otpStore.delete(k);
  }
  for (const [k, v] of emailRateLimits) {
    if (now >= v.resetAt) emailRateLimits.delete(k);
  }
  for (const [k, v] of ipRateLimits) {
    if (now >= v.resetAt) ipRateLimits.delete(k);
  }
  for (const [k, v] of verifiedTickets) {
    if (now >= v.expiresAt) verifiedTickets.delete(k);
  }
}, 5 * 60 * 1000).unref();

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '16kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Status endpoint (never leaks secrets)
  app.get('/api/auth/email-status', (_req: Request, res: Response) => {
    const provider = getEmailProvider();
    res.json({ configured: provider !== null, provider });
  });

  // Send 6-digit verification code to email
  app.post('/api/auth/send-code', async (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    if (!getEmailProvider()) {
      res.status(503).json({
        error: '6-digit email codes are unavailable until an email provider is connected.',
        code: 'EMAIL_NOT_CONFIGURED',
      });
      return;
    }

    const clientIp = req.ip || 'unknown';
    const existing = otpStore.get(email);
    const now = Date.now();
    if (existing && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSec}s before requesting another code.`,
      });
      return;
    }

    if (
      !consumeRateLimit(emailRateLimits, email, MAX_EMAIL_SENDS_PER_WINDOW) ||
      !consumeRateLimit(ipRateLimits, clientIp, MAX_IP_SENDS_PER_WINDOW)
    ) {
      res.status(429).json({ error: 'Too many code requests. Try again in a few minutes.' });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtp(email, code);

    try {
      await sendVerificationEmail(email, code);
      otpStore.set(email, {
        codeHash,
        expiresAt: now + OTP_TTL_MS,
        attempts: 0,
        lastSentAt: now,
      });
      res.json({ ok: true, expiresInSeconds: Math.floor(OTP_TTL_MS / 1000) });
    } catch (err) {
      console.error('send-code error:', err instanceof Error ? err.message : 'unknown');
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not send email right now.',
      });
    }
  });

  // Verify 6-digit code
  app.post('/api/auth/verify-code', (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!email || !/^\d{6}$/.test(rawCode)) {
      res.status(400).json({ error: 'Enter a valid email and 6-digit code.' });
      return;
    }

    const record = otpStore.get(email);
    if (!record) {
      res.status(400).json({ error: 'No active code found for this email. Request a new code.' });
      return;
    }

    if (Date.now() >= record.expiresAt) {
      otpStore.delete(email);
      res.status(400).json({ error: 'That code expired. Request a new 6-digit code.' });
      return;
    }

    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      otpStore.delete(email);
      res.status(429).json({ error: 'Too many wrong attempts. Request a new code.' });
      return;
    }

    const expectedHash = hashOtp(email, rawCode);
    if (!safeEqualHex(record.codeHash, expectedHash)) {
      record.attempts += 1;
      const remaining = MAX_VERIFY_ATTEMPTS - record.attempts;
      if (remaining <= 0) {
        otpStore.delete(email);
        res.status(429).json({ error: 'Too many wrong attempts. Request a new code.' });
      } else {
        res.status(400).json({
          error: `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        });
      }
      return;
    }

    // Consume code (single-use) and issue short-lived verification ticket
    otpStore.delete(email);
    const ticket = crypto.randomBytes(24).toString('hex');
    verifiedTickets.set(ticket, { email, expiresAt: Date.now() + TICKET_TTL_MS });

    res.json({ ok: true, verifiedEmail: email, verificationTicket: ticket });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

void startServer();
