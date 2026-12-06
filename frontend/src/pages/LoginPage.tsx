import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { api, User } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AuthShell } from '../components/AuthShell';

export const LoginPage: React.FC = () => {
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await api<{ user: User }>('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      setUser(data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Authentication // Gate G1"
      titleTop="Enter the"
      titleAccent="Vault."
      subtitle="Authenticate with your registered credentials to access private documents, manage view/download permissions, and inspect your tamper-evident audit trail."
    >
      <div className="space-y-6 relative z-10">
        <div>
          <p className="tv-mono text-xs uppercase text-[#9fc4c5]">Session Verification / 001</p>
          <h2 className="text-3xl font-light text-[#e8dfd4] mt-1.5">Log In</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="tv-mono block text-xs uppercase text-[#819096] mb-2">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alice@company.com"
              className="w-full bg-[#051016] border px-4 py-3.5 text-base text-[#e8dfd4]"
            />
          </div>

          <div>
            <label className="tv-mono block text-xs uppercase text-[#819096] mb-2">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full bg-[#051016] border px-4 py-3.5 pr-12 text-base text-[#e8dfd4]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
                className="absolute right-3.5 top-3.5 text-[#819096] hover:text-[#e8dfd4]"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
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
            {loading ? 'Authenticating...' : 'Authenticate & Enter ↗'}
          </button>
        </form>

        <p className="tv-mono text-center text-xs uppercase text-[#819096] pt-2">
          New to VaultSphere?{' '}
          <Link to="/register" className="text-[#9cd9dc] hover:underline">
            Create Account
          </Link>
        </p>
      </div>
    </AuthShell>
  );
};
