import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Moon, Sun, ArrowRight, ShieldCheck, Mail } from 'lucide-react';
import type { AuthUser, ThemeMode } from '../types';
import { HERO_BANNER_IMAGE } from '../data/presets';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  needsAdminSetup: boolean;
  otpConfigured: boolean;
  initialError?: string | null;
  onAuthenticated: (token: string, user: AuthUser, justClaimedAdmin?: boolean) => void;
}

type AuthTab = 'login' | 'register' | 'admin-setup';

export function LoginScreen({
  theme,
  onToggleTheme,
  needsAdminSetup,
  otpConfigured,
  initialError,
  onAuthenticated,
}: LoginScreenProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Email OTP state
  const [otpStep, setOtpStep] = useState<'request' | 'verify'>('request');
  const [otpCode, setOtpCode] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [resendInSec, setResendInSec] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setError(initialError || null);
  }, [initialError]);

  const parseJsonSafe = async (res: Response): Promise<{ ok: boolean; data: Record<string, unknown> }> => {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return { ok: false, data: {} };
    }
    try {
      const parsed = (await res.json()) as Record<string, unknown>;
      return { ok: true, data: parsed && typeof parsed === 'object' ? parsed : {} };
    } catch {
      return { ok: false, data: {} };
    }
  };

  useEffect(() => {
    if (resendInSec <= 0) return;
    const timer = window.setTimeout(() => {
      setResendInSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendInSec]);

  const isSetupMode = tab === 'admin-setup' && needsAdminSetup;
  const isRegisterMode = tab === 'register';
  const isVerifyStep = isRegisterMode && otpStep === 'verify';

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
    setOtpNotice(null);
    setPassword('');
    setConfirmPassword('');
    setOtpStep('request');
    setOtpCode('');
  };

  const requestOtpCode = async () => {
    setError(null);
    setOtpNotice(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          purpose: 'signup',
          ...(name.trim() ? { name: name.trim() } : {}),
        }),
      });
      const { ok: isJson, data } = await parseJsonSafe(res);
      if (!isJson) {
        setError(`Authentication server returned an unexpected response (HTTP ${res.status}).`);
        return;
      }
      if (!res.ok) {
        if (typeof data.retryAfterSec === 'number') {
          setResendInSec(data.retryAfterSec);
        }
        setError(
          typeof data.message === 'string'
            ? data.message
            : 'Unable to send OTP code right now.'
        );
        return;
      }

      setOtpStep('verify');
      setOtpCode('');
      setResendInSec(typeof data.cooldownSec === 'number' ? data.cooldownSec : 45);
      setOtpNotice(`6-digit code sent to ${trimmedEmail}. Valid for 10 minutes.`);
    } catch {
      setError('Could not reach authentication server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const verifyOtpCode = async () => {
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    const cleanedCode = otpCode.trim().replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanedCode)) {
      setError('Enter the 6-digit verification code from your email.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          code: cleanedCode,
        }),
      });
      const { ok: isJson, data } = await parseJsonSafe(res);
      if (!isJson) {
        setError(`Authentication server returned an unexpected response (HTTP ${res.status}).`);
        return;
      }
      if (!res.ok) {
        setError(
          typeof data.message === 'string'
            ? data.message
            : 'Invalid or expired code.'
        );
        return;
      }

      if (typeof data.token === 'string' && data.user && typeof data.user === 'object' && 'email' in data.user) {
        onAuthenticated(data.token, data.user as AuthUser, false);
      } else {
        setError('Unexpected response from server.');
      }
    } catch {
      setError('Could not reach authentication server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isVerifyStep) {
      await verifyOtpCode();
      return;
    }

    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if ((isSetupMode || isRegisterMode) && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const endpoint = isSetupMode
      ? '/api/auth/bootstrap-admin'
      : isRegisterMode
        ? '/api/auth/register'
        : '/api/auth/login';

    setSubmitting(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          ...(isRegisterMode && name.trim() ? { name: name.trim() } : {}),
        }),
      });

      const { ok: isJson, data } = await parseJsonSafe(res);
      if (!isJson) {
        setError(
          `Authentication server returned an unexpected response (HTTP ${res.status}). Check your server deployment or Vercel logs.`
        );
        return;
      }
      if (!res.ok) {
        if (typeof data.retryAfterSec === 'number') {
          setResendInSec(data.retryAfterSec);
        }
        setError(typeof data.message === 'string' ? data.message : 'Unable to sign in. Please try again.');
        return;
      }

      if (isRegisterMode && data.requiresOtp) {
        setOtpStep('verify');
        setOtpCode('');
        setResendInSec(typeof data.cooldownSec === 'number' ? data.cooldownSec : 45);
        setOtpNotice(`6-digit OTP sent to ${trimmedEmail}. Enter it to complete signup.`);
        return;
      }

      if (typeof data.token === 'string' && data.user && typeof data.user === 'object' && 'email' in data.user) {
        onAuthenticated(data.token, data.user as AuthUser, isSetupMode);
      } else {
        setError('Unexpected response from server.');
      }
    } catch {
      setError('Could not reach authentication server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-12 bg-[#F6F4EE] dark:bg-[#11110F] text-[#191815] dark:text-[#EFECE4]">
      {/* Left Auth Column */}
      <div className="lg:col-span-6 flex flex-col justify-between px-5 sm:px-12 py-6 sm:py-8 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] min-h-dvh">
        <header className="flex items-center justify-between gap-3">
          <span className="font-editorial text-2xl font-semibold tracking-tight whitespace-nowrap shrink-0">
            Pear
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton variant="subtle" label="Download App" />
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Paper' : 'Ink'}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[420px] py-10 space-y-7">
          <div className="space-y-2">
            {isSetupMode ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-mono text-[#4F6413] dark:text-[#B8CF5E]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>First-run admin setup</span>
              </p>
            ) : isVerifyStep ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-mono text-[#4F6413] dark:text-[#B8CF5E]">
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>Email verification</span>
              </p>
            ) : (
              <p className="text-xs font-mono text-[#5C5950] dark:text-[#9A968A]">
                Creative story &amp; chat studio
              </p>
            )}

            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
              {isSetupMode
                ? 'Claim admin access.'
                : isVerifyStep
                  ? 'Verify your email.'
                  : isRegisterMode
                    ? 'Create your account.'
                    : 'Sign in to Pear.'}
            </h1>

            <p className="text-sm leading-relaxed text-[#5C5950] dark:text-[#9A968A]">
              {isSetupMode
                ? 'Set the admin email and password once. You can also configure ADMIN_EMAIL and ADMIN_PASSWORD in Settings > Secrets.'
                : isVerifyStep
                  ? 'We sent a 6-digit OTP to your email. Enter it below to finish creating your account.'
                  : isRegisterMode
                    ? 'Enter your details and we’ll email a 6-digit OTP to verify your account.'
                    : 'Sign in with your email and password (member or admin account).'}
            </p>
          </div>

          <div
            className={`grid gap-1 p-1 rounded-lg bg-[#EFECE3] dark:bg-[#181815] border border-[#DCD7CA] dark:border-[#2C2B25] ${
              needsAdminSetup ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            <button
              type="button"
              onClick={() => switchTab('login')}
              className={`py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'login'
                  ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                  : 'text-[#5C5950] dark:text-[#9A968A]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchTab('register')}
              className={`py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'register'
                  ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                  : 'text-[#5C5950] dark:text-[#9A968A]'
              }`}
            >
              Sign up
            </button>
            {needsAdminSetup ? (
              <button
                type="button"
                onClick={() => switchTab('admin-setup')}
                className={`py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'admin-setup'
                    ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                    : 'text-[#5C5950] dark:text-[#9A968A]'
                }`}
              >
                Admin
              </button>
            ) : null}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {isRegisterMode && !otpConfigured ? (
              <div className="rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#EFECE3]/70 dark:bg-[#1A1A16] px-3.5 py-2.5 text-xs leading-relaxed text-[#5C5950] dark:text-[#9A968A]">
                Add <span className="font-mono text-[#191815] dark:text-[#EFECE4]">RESEND_API_KEY</span>{' '}
                (and optional <span className="font-mono text-[#191815] dark:text-[#EFECE4]">RESEND_FROM_EMAIL</span>) in Settings &gt; Secrets to enable live OTP delivery.
              </div>
            ) : null}

            {isRegisterMode && !isVerifyStep ? (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#5C5950] dark:text-[#9A968A]">
                  Name (optional)
                </span>
                <input
                  type="text"
                  autoComplete="name"
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="How should Pear address you?"
                  className="w-full rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#181815] px-3.5 py-2.5 text-base sm:text-sm text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
                />
              </label>
            ) : null}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#5C5950] dark:text-[#9A968A]">
                Email
              </span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                readOnly={isVerifyStep}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#181815] px-3.5 py-2.5 text-base sm:text-sm text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] read-only:opacity-75 focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
              />
            </label>

            {isVerifyStep ? (
              <div className="space-y-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#5C5950] dark:text-[#9A968A]">
                    6-digit code
                  </span>
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#181815] px-3.5 py-2.5 font-mono text-lg tracking-[0.3em] text-center text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
                  />
                </label>

                <div className="flex items-center justify-between text-xs text-[#5C5950] dark:text-[#9A968A]">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep('request');
                      setOtpCode('');
                      setOtpNotice(null);
                      setError(null);
                    }}
                    className="hover:underline cursor-pointer"
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={submitting || resendInSec > 0}
                    onClick={() => void requestOtpCode()}
                    className="text-[#4F6413] dark:text-[#B8CF5E] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                  >
                    {resendInSec > 0 ? `Resend in ${resendInSec}s` : 'Resend code'}
                  </button>
                </div>
              </div>
            ) : null}

            {!isVerifyStep ? (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#5C5950] dark:text-[#9A968A]">
                  Password
                </span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSetupMode || isRegisterMode ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                    className="w-full rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#181815] pl-3.5 pr-10 py-2.5 text-base sm:text-sm text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
            ) : null}

            {!isVerifyStep && (isSetupMode || isRegisterMode) ? (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#5C5950] dark:text-[#9A968A]">
                  Confirm password
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  className="w-full rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#181815] px-3.5 py-2.5 text-base sm:text-sm text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
                />
              </label>
            ) : null}

            {otpNotice && !error ? (
              <div
                role="status"
                className="rounded-lg border border-[#4F6413]/40 dark:border-[#B8CF5E]/40 bg-[#4F6413]/10 dark:bg-[#B8CF5E]/10 px-3.5 py-2.5 text-xs text-[#37460C] dark:text-[#D5E68C]"
              >
                {otpNotice}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-lg border border-[#8F2D22]/40 dark:border-[#E57368]/40 bg-[#8F2D22]/10 dark:bg-[#E57368]/10 px-3.5 py-2.5 text-xs leading-relaxed break-words text-[#6B1F17] dark:text-[#F4B4AE]"
              >
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#4F6413] text-[#FAF9F5] hover:bg-[#41530F] dark:bg-[#B8CF5E] dark:text-[#11110F] dark:hover:bg-[#A6BD4F] px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span>
                {submitting
                  ? 'Working…'
                  : isSetupMode
                    ? 'Claim Admin & Continue'
                    : isVerifyStep
                      ? 'Verify & Create Account'
                      : isRegisterMode
                        ? 'Sign up & Send OTP'
                        : 'Sign in'}
              </span>
              {!submitting ? <ArrowRight className="w-4 h-4" /> : null}
            </button>
          </form>
        </main>

        <footer className="text-xs text-[#5C5950] dark:text-[#9A968A]">
          Sessions stay verified on the server and keep each account’s drafts separate.
        </footer>
      </div>

      {/* Right Editorial Panel */}
      <aside className="hidden lg:block lg:col-span-6 p-4">
        <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#181815]">
          {!imgFailed ? (
            <img
              src={HERO_BANNER_IMAGE}
              alt="Late-night writer studio beside a rain-streaked window illuminated by a brass desk lamp"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#23261A] via-[#171713] to-[#0E0E0C]" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <div className="absolute bottom-8 left-8 right-8 space-y-2 text-[#F4F2EB]">
            <p className="font-editorial text-3xl leading-snug max-w-[24ch]">
              Bold fiction and candid talk in English, Hinglish, and Hindi.
            </p>
            <p className="text-xs font-mono text-[#D6D2C7]">
              Nine dedicated modes · Clean story prose
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
