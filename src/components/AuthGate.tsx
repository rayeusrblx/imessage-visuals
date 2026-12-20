import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { generateFakePhoneNumber, normalizePhoneKey } from '../lib/phoneNumbers';
import { PhoneNumberPicker } from './PhoneNumberPicker';

export interface EmailSignUpPayload {
  email: string;
  password: string;
  displayName: string;
  phoneNumber: string;
  phoneCountry: string;
}

interface AuthGateProps {
  onGoogleSignIn: () => Promise<void>;
  onEmailLogIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (payload: EmailSignUpPayload) => Promise<void>;
}

type AuthMode = 'login' | 'signup';
type SignupStep = 'email' | 'code' | 'password';

export const AuthGate: React.FC<AuthGateProps> = ({
  onGoogleSignIn,
  onEmailLogIn,
  onEmailSignUp,
}) => {
  const [showEmailAuth, setShowEmailAuth] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [signupStep, setSignupStep] = useState<SignupStep>('email');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phoneCountry, setPhoneCountry] = useState('GB');
  const [phoneNumber, setPhoneNumber] = useState(() => generateFakePhoneNumber('GB'));

  // 6-digit OTP boxes
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const digitRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [cooldown, setCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    null
  );
  const [emailProviderReady, setEmailProviderReady] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/email-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.configured === 'boolean') {
          setEmailProviderReady(data.configured);
        }
      })
      .catch(() => {
        if (active) setEmailProviderReady(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setSignupStep('email');
    setDigits(['', '', '', '', '', '']);
    setPassword('');
    setConfirmPassword('');
    setStatusMsg(null);
  };

  const handleSendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
      setStatusMsg({ type: 'err', text: 'Enter a valid email address.' });
      return;
    }

    setBusy(true);
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleaned }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setStatusMsg({
          type: 'err',
          text: data.error || 'Could not send verification code.',
        });
        return;
      }

      setEmail(cleaned);
      setDigits(['', '', '', '', '', '']);
      setSignupStep('code');
      setCooldown(30);
      setStatusMsg({ type: 'ok', text: `6-digit code sent to ${cleaned}.` });
      window.setTimeout(() => digitRefs.current[0]?.focus(), 80);
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error sending verification code.' });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = digits.join('');
    if (!/^\d{6}$/.test(code)) {
      setStatusMsg({ type: 'err', text: 'Enter all 6 digits from your email.' });
      return;
    }

    setBusy(true);
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setStatusMsg({
          type: 'err',
          text: data.error || 'Invalid or expired 6-digit code.',
        });
        return;
      }

      setSignupStep('password');
      setStatusMsg({ type: 'ok', text: 'Email verified! Pick your number and password.' });
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error verifying code.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i++) {
          next[i] = chars[i] || '';
        }
        return next;
      });
      const focusIdx = Math.min(5, chars.length);
      digitRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });

    if (index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    }
  };

  const handleLogInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !password) {
      setStatusMsg({ type: 'err', text: 'Enter your email and password.' });
      return;
    }

    setBusy(true);
    try {
      await onEmailLogIn(cleanedEmail, password);
    } catch (err) {
      setStatusMsg({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      setStatusMsg({ type: 'err', text: 'Enter a valid email address.' });
      return;
    }
    if (!normalizePhoneKey(phoneNumber)) {
      setStatusMsg({ type: 'err', text: 'Pick or generate a valid virtual phone number.' });
      return;
    }
    if (password.length < 6) {
      setStatusMsg({ type: 'err', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      setStatusMsg({ type: 'err', text: 'Passwords do not match.' });
      return;
    }

    setBusy(true);
    try {
      await onEmailSignUp({
        email: cleanedEmail,
        password,
        displayName: displayName.trim(),
        phoneNumber: phoneNumber.trim(),
        phoneCountry,
      });
    } catch (err) {
      setStatusMsg({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setStatusMsg(null);
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setStatusMsg({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="no-scrollbar flex h-screen w-screen items-start justify-center overflow-y-auto bg-black px-5 py-8 text-white sm:items-center">
      <div className="flex w-full max-w-[360px] flex-col items-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[#1C85FF]">
          <MessageCircle className="h-8 w-8 fill-white text-white" />
        </div>
        <h1 className="mt-4 text-[24px] font-bold tracking-tight text-white">
          {showEmailAuth ? (mode === 'login' ? 'Log In' : 'Create Account') : 'Welcome'}
        </h1>
        <p className="mt-1.5 text-center text-[13.5px] leading-snug text-[#8E8E93]">
          {!showEmailAuth
            ? 'Sign in to pick your virtual phone number and message friends.'
            : mode === 'login'
            ? 'Sign in with your email and password.'
            : emailProviderReady === false
            ? 'Pick a virtual number — friends can only add you with it.'
            : signupStep === 'email'
            ? 'Enter your email to receive a 6-digit verification code.'
            : signupStep === 'code'
            ? `Enter the 6-digit code sent to ${email}`
            : 'Choose your virtual number and password.'}
        </p>

        {/* Primary zero-setup Google Sign-In */}
        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="mt-6 flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-white text-[15px] font-semibold text-black transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        {!showEmailAuth && statusMsg && (
          <p
            className={`mt-3 text-center text-[12.5px] leading-snug ${
              statusMsg.type === 'ok'
                ? 'text-[#30D158]'
                : statusMsg.type === 'info'
                ? 'text-[#0A84FF]'
                : 'text-[#FF453A]'
            }`}
          >
            {statusMsg.text}
          </p>
        )}

        <button
          type="button"
          onClick={() => {
            setShowEmailAuth((prev) => !prev);
            setStatusMsg(null);
          }}
          className="mt-5 text-[13px] font-medium text-[#8E8E93] transition-colors hover:text-white"
        >
          {showEmailAuth ? 'Hide Email & Password' : 'Use Email & Password instead'}
        </button>

        {/* Segmented mode switcher */}
        {showEmailAuth && (
          <div className="mt-4 grid w-full grid-cols-2 rounded-xl bg-[#161618] p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 text-[13.5px] font-semibold transition-colors ${
                mode === 'login' ? 'bg-[#2C2C2E] text-white' : 'text-[#8E8E93]'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`rounded-lg py-2 text-[13.5px] font-semibold transition-colors ${
                mode === 'signup' ? 'bg-[#2C2C2E] text-white' : 'text-[#8E8E93]'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {/* LOG IN PAGE */}
        {showEmailAuth && mode === 'login' && (
          <form onSubmit={handleLogInSubmit} className="mt-5 w-full space-y-3">
            <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#161618]">
              <div className="border-b border-white/[0.08] px-3.5 py-2.5">
                <label htmlFor="login-email" className="block text-[11px] font-medium text-[#8E8E93]">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
              <div className="px-3.5 py-2.5">
                <label
                  htmlFor="login-password"
                  className="block text-[11px] font-medium text-[#8E8E93]"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? 'Logging in...' : 'Log In'}
            </button>
          </form>
        )}

        {/* DIRECT SIGN UP WITH VIRTUAL PHONE NUMBER (when no SMTP/Resend configured) */}
        {showEmailAuth && mode === 'signup' && emailProviderReady === false && (
          <form onSubmit={handleSignUpSubmit} className="mt-5 w-full space-y-3">
            <PhoneNumberPicker
              idPrefix="direct-signup"
              countryCode={phoneCountry}
              phoneNumber={phoneNumber}
              onCountryChange={setPhoneCountry}
              onPhoneChange={setPhoneNumber}
            />

            <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#161618]">
              <div className="border-b border-white/[0.08] px-3.5 py-2.5">
                <label htmlFor="direct-signup-name" className="block text-[11px] font-medium text-[#8E8E93]">
                  Display Name
                </label>
                <input
                  id="direct-signup-name"
                  type="text"
                  maxLength={40}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How friends see you"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
              <div className="border-b border-white/[0.08] px-3.5 py-2.5">
                <label htmlFor="direct-signup-email" className="block text-[11px] font-medium text-[#8E8E93]">
                  Email Address
                </label>
                <input
                  id="direct-signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
              <div className="border-b border-white/[0.08] px-3.5 py-2.5">
                <label htmlFor="direct-signup-password" className="block text-[11px] font-medium text-[#8E8E93]">
                  Password
                </label>
                <input
                  id="direct-signup-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
              <div className="px-3.5 py-2.5">
                <label htmlFor="direct-signup-confirm" className="block text-[11px] font-medium text-[#8E8E93]">
                  Confirm Password
                </label>
                <input
                  id="direct-signup-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        {/* SIGN UP WITH 6-DIGIT CODE (when email provider is configured) */}
        {showEmailAuth && mode === 'signup' && emailProviderReady !== false && signupStep === 'email' && (
          <form onSubmit={handleSendCode} className="mt-5 w-full space-y-3">
            <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#161618] px-3.5 py-2.5">
              <label htmlFor="signup-email" className="block text-[11px] font-medium text-[#8E8E93]">
                Email Address
              </label>
              <div className="mt-0.5 flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-[#6E6E73]" />
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? 'Sending code...' : 'Send 6-Digit Code'}
            </button>
          </form>
        )}

        {showEmailAuth && mode === 'signup' && emailProviderReady !== false && signupStep === 'code' && (
          <form onSubmit={handleVerifyCode} className="mt-5 w-full space-y-4">
            <div className="flex items-center justify-between gap-2">
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    digitRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                  aria-label={`Digit ${idx + 1}`}
                  className="h-13 w-full rounded-xl border border-white/15 bg-[#161618] text-center text-[22px] font-bold text-white tabular-nums focus:border-[#1C85FF] focus:outline-none"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? 'Verifying...' : 'Verify Code'}
            </button>

            <div className="flex items-center justify-between text-[12.5px]">
              <button
                type="button"
                onClick={() => {
                  setSignupStep('email');
                  setStatusMsg(null);
                }}
                className="flex items-center gap-1 text-[#8E8E93] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Change email</span>
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || busy}
                onClick={() => void handleSendCode()}
                className="text-[#0A84FF] disabled:text-[#6E6E73]"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </div>
          </form>
        )}

        {showEmailAuth && mode === 'signup' && emailProviderReady !== false && signupStep === 'password' && (
          <form onSubmit={handleSignUpSubmit} className="mt-5 w-full space-y-3">
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-[#30D158]/15 py-2 text-[12.5px] font-medium text-[#30D158]">
              <ShieldCheck className="h-4 w-4" />
              <span>{email} verified</span>
            </div>

            <PhoneNumberPicker
              idPrefix="code-signup"
              countryCode={phoneCountry}
              phoneNumber={phoneNumber}
              onCountryChange={setPhoneCountry}
              onPhoneChange={setPhoneNumber}
            />

            <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#161618]">
              <div className="border-b border-white/[0.08] px-3.5 py-2.5">
                <label htmlFor="signup-name" className="block text-[11px] font-medium text-[#8E8E93]">
                  Display Name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  maxLength={40}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How friends see you"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
              <div className="border-b border-white/[0.08] px-3.5 py-2.5">
                <label
                  htmlFor="signup-password"
                  className="block text-[11px] font-medium text-[#8E8E93]"
                >
                  Password
                </label>
                <input
                  id="signup-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
              <div className="px-3.5 py-2.5">
                <label
                  htmlFor="signup-confirm"
                  className="block text-[11px] font-medium text-[#8E8E93]"
                >
                  Confirm Password
                </label>
                <input
                  id="signup-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="mt-0.5 w-full bg-transparent text-[15px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        {showEmailAuth && statusMsg && (
          <p
            className={`mt-3 text-center text-[12.5px] leading-snug ${
              statusMsg.type === 'ok'
                ? 'text-[#30D158]'
                : statusMsg.type === 'info'
                ? 'text-[#0A84FF]'
                : 'text-[#FF453A]'
            }`}
          >
            {statusMsg.text}
          </p>
        )}
      </div>
    </div>
  );
};

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is turned off. Use Continue with Google above instead (no setup needed).';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'That email already has an account. Try logging in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window closed.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}
