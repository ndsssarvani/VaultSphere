import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { api, User } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AuthShell } from '../components/AuthShell';

export const RegisterPage: React.FC = () => {
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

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
      const data = await api<{ user: User }>('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      setUser(data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Identity Provisioning // Private Vault"
      titleTop="Create your"
      titleAccent="Vault."
      subtitle="Every document you upload is private by default, protected by server-side authorization, expiry timers, and SHA-256 hash-chained audit logs."
    >
      <div className="space-y-4 relative z-10">
        <div>
          <p className="tv-mono text-[10px] uppercase text-[#9fc4c5]">New Account / 002</p>
          <h2 className="text-2xl font-light text-[#e8dfd4] mt-1">Sign Up</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="tv-mono block text-[10px] uppercase text-[#819096] mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alice Chen"
              className="w-full bg-[#051016] border px-3.5 py-2 text-sm text-[#e8dfd4]"
            />
          </div>

          <div>
            <label className="tv-mono block text-[10px] uppercase text-[#819096] mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alice@company.com"
              className="w-full bg-[#051016] border px-3.5 py-2 text-sm text-[#e8dfd4]"
            />
          </div>

          <div>
            <label className="tv-mono block text-[10px] uppercase text-[#819096] mb-1">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full bg-[#051016] border px-3.5 py-2 pr-10 text-sm text-[#e8dfd4]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-2.5 text-[#819096] hover:text-[#e8dfd4]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="tv-mono block text-[10px] uppercase text-[#819096] mb-1">
              Confirm Password
            </label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full bg-[#051016] border px-3.5 py-2 text-sm text-[#e8dfd4]"
            />
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/35 text-red-300 text-xs px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 py-3 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Provisioning Vault...' : 'Create Account ↗'}
          </button>
        </form>

        <p className="tv-mono text-center text-[10px] uppercase text-[#819096] pt-1">
          Already registered?{' '}
          <Link to="/login" className="text-[#9cd9dc] hover:underline">
            Log In
          </Link>
        </p>
      </div>
    </AuthShell>
  );
};
