import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, MailCheck, RotateCcw, ArrowLeft } from 'lucide-react';
import { api, User } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AuthShell } from '../components/AuthShell';

export const RegisterPage: React.FC = () => {
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [expirySeconds, setExpirySeconds] = useState(300);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (step !== 'otp') return;
    const timer = setInterval(() => {
      setResendCooldown((c) => (c > 0 ? c - 1 : 0));
      setExpirySeconds((e) => (e > 0 ? e - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const data = await api<{
        otpRequired?: boolean;
        email?: string;
        expiresInSeconds?: number;
        resendCooldownSeconds?: number;
        user?: User;
      }>('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      if (data.otpRequired) {
        setStep('otp');
        setDigits(['', '', '', '', '', '']);
        setExpirySeconds(data.expiresInSeconds ?? 300);
        setResendCooldown(data.resendCooldownSeconds ?? 60);
        setSuccessMsg(`A 6-digit verification code was sent to ${data.email || email}.`);
        setTimeout(() => inputRefs.current[0]?.focus(), 50);
      } else if (data.user) {
        setUser(data.user);
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }
    const next = [...digits];
    next[index] = clean[clean.length - 1];
    setDigits(next);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    const focusIndex = Math.min(pasted.length, 5);
    inputRefs.current[focusIndex]?.focus();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const otp = digits.join('');
    if (otp.length !== 6) {
      setError('Please enter the complete 6-digit verification code');
      return;
    }

    setLoading(true);
    try {
      const data = await api<{ user: User; message?: string }>('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp }),
      });
      setSuccessMsg('Email verified! Redirecting to your TrustVault...');
      setUser(data.user);
      setTimeout(() => navigate('/dashboard'), 400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const data = await api<{ expiresInSeconds?: number; resendCooldownSeconds?: number }>(
        '/api/auth/resend-otp',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        }
      );
      setDigits(['', '', '', '', '', '']);
      setExpirySeconds(data.expiresInSeconds ?? 300);
      setResendCooldown(data.resendCooldownSeconds ?? 60);
      setSuccessMsg('A new 6-digit verification code has been sent.');
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend code');
    } finally {
      setLoading(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <AuthShell
      eyebrow="Identity Provisioning // Email OTP Verified"
      titleTop={step === 'form' ? 'Create your' : 'Verify your'}
      titleAccent={step === 'form' ? 'Vault.' : 'Identity.'}
      subtitle="Every document you upload is private by default, protected by verified identity, server-side authorization, expiry timers, and SHA-256 hash-chained audit logs."
    >
      {step === 'form' ? (
        <div className="space-y-5 relative z-10">
          <div>
            <p className="tv-mono text-xs uppercase text-[#9fc4c5]">New Account / 002</p>
            <h2 className="text-3xl font-light text-[#e8dfd4] mt-1.5">Sign Up</h2>
          </div>

          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            <div>
              <label className="tv-mono block text-xs uppercase text-[#819096] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alice Chen"
                className="w-full bg-[#051016] border px-4 py-3 text-base text-[#e8dfd4]"
              />
            </div>

            <div>
              <label className="tv-mono block text-xs uppercase text-[#819096] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alice@company.com"
                className="w-full bg-[#051016] border px-4 py-3 text-base text-[#e8dfd4]"
              />
            </div>

            <div>
              <label className="tv-mono block text-xs uppercase text-[#819096] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full bg-[#051016] border px-4 py-3 pr-12 text-base text-[#e8dfd4]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3.5 top-3 text-[#819096] hover:text-[#e8dfd4]"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="tv-mono block text-xs uppercase text-[#819096] mb-1.5">
                Confirm Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full bg-[#051016] border px-4 py-3 text-base text-[#e8dfd4]"
              />
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/35 text-red-300 text-sm px-4 py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 py-4 text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Sending Verification Code...' : 'Create Account ↗'}
            </button>
          </form>

          <p className="tv-mono text-center text-xs uppercase text-[#819096] pt-1">
            Already registered?{' '}
            <Link to="/login" className="text-[#9cd9dc] hover:underline">
              Log In
            </Link>
          </p>
        </div>
      ) : (
        <div className="space-y-5 relative z-10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="tv-mono text-xs uppercase text-[#9fc4c5] flex items-center gap-1.5">
                <MailCheck className="w-4 h-4 text-[#9cd9dc]" /> Email Verification / 003
              </p>
              <h2 className="text-3xl font-light text-[#e8dfd4] mt-1.5">Enter 6-Digit Code</h2>
            </div>
            <span className="tv-mono text-xs px-2.5 py-1 bg-[#051016] border border-[rgba(216,220,213,0.2)] text-[#9cd9dc]">
              {expirySeconds > 0 ? formatTimer(expirySeconds) : 'EXPIRED'}
            </span>
          </div>

          <p className="text-sm text-[#95a3a7]">
            We sent a 6-digit verification code to{' '}
            <strong className="text-[#e8dfd4]">{email}</strong>. Never share this code with anyone.
          </p>

          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <div className="grid grid-cols-6 gap-2 sm:gap-3">
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  aria-label={`OTP digit ${idx + 1}`}
                  value={digit}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                  onPaste={handlePaste}
                  className="w-full h-14 text-center font-mono text-2xl font-bold bg-[#051016] border text-[#e8dfd4]"
                />
              ))}
            </div>

            {successMsg && (
              <div className="bg-emerald-500/10 border border-emerald-500/35 text-emerald-300 text-xs px-3.5 py-2.5">
                {successMsg}
              </div>
            )}

            {error && (
              <div className="bg-red-500/10 border border-red-500/35 text-red-300 text-xs px-3.5 py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 py-4 text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Verifying Code...' : 'Verify Email ↗'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[rgba(216,220,213,0.14)] text-xs">
            <button
              type="button"
              onClick={handleResend}
              disabled={resendCooldown > 0 || loading}
              className="tv-mono uppercase inline-flex items-center gap-1.5 text-[#9cd9dc] disabled:text-[#819096] disabled:cursor-not-allowed cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {resendCooldown > 0 ? `Resend Code (${resendCooldown}s)` : 'Resend Code'}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('form');
                setError(null);
                setSuccessMsg(null);
              }}
              className="tv-mono uppercase inline-flex items-center gap-1.5 text-[#819096] hover:text-[#e8dfd4] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Change Email
            </button>
          </div>
        </div>
      )}
    </AuthShell>
  );
};
