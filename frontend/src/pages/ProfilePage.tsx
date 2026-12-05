import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogOut, KeyRound, Lock, FileClock, FolderLock, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const gates = [
    { code: 'G1', label: 'Server-Side Authorization', status: 'ENFORCED' },
    { code: 'G2', label: 'Immediate Revocation', status: 'ACTIVE' },
    { code: 'G3', label: 'View vs. Download Isolation', status: 'ENFORCED' },
    { code: 'G4', label: 'Owner-Only Sharing & Expiry', status: 'ENFORCED' },
    { code: 'G5', label: 'SHA-256 Append-Only Audit', status: 'VERIFIED' },
  ];

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(216,220,213,0.16)] pb-5">
        <div>
          <p className="tv-mono text-[10px] uppercase tracking-[0.25em] text-[#9cd9dc]">
            Identity &amp; Session Telemetry
          </p>
          <h1 className="text-3xl font-light text-[#e8dfd4] tracking-tight mt-1">
            Profile &amp; <em className="font-serif italic text-[#a6b4b5]">Security.</em>
          </h1>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="tv-mono uppercase inline-flex items-center gap-2 bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-semibold px-5 py-2.5 cursor-pointer transition"
        >
          <LogOut className="w-4 h-4" />
          End Current Session
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Identity & Orbital Card */}
        <div className="lg:col-span-5 tv-scan-panel p-7 space-y-6 flex flex-col justify-between">
          <div className="space-y-5 relative z-10">
            <div className="flex items-center justify-between">
              <span className="tv-mono text-[10px] uppercase text-[#9fc4c5] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#9cd9dc]" /> Verified Account
              </span>
              <span className="tv-mono px-2.5 py-0.5 text-[10px] uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Session Active
              </span>
            </div>

            <div className="flex items-center gap-5 py-2">
              <div className="relative w-20 h-20 shrink-0" style={{ perspective: '500px' }}>
                <div className="tv-orbit-1 absolute inset-0 rounded-full border border-[#c6a67e]/40" />
                <div className="tv-orbit-2 absolute inset-1.5 rounded-full border border-dashed border-[#9cd9dc]/45" />
                <div
                  className="absolute inset-4 rounded-full"
                  style={{
                    background: 'radial-gradient(circle at 30% 25%, #31444d99, #030a12 75%)',
                    boxShadow: '-4px -4px 20px rgba(89,153,161,0.25)',
                  }}
                />
              </div>
              <div className="min-w-0">
                <div className="text-xl font-light text-white truncate">{user?.name}</div>
                <div className="tv-mono text-xs text-[#9cd9dc] truncate mt-0.5">{user?.email}</div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[rgba(216,220,213,0.16)] text-sm">
              <div>
                <dt className="tv-mono text-[10px] uppercase text-[#819096]">Role</dt>
                <dd className="mt-1">
                  <span className="tv-mono px-2.5 py-0.5 text-xs bg-slate-800 text-[#e8dfd4] uppercase">
                    {user?.role}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="tv-mono text-[10px] uppercase text-[#819096]">Password Hash</dt>
                <dd className="tv-mono text-xs text-[#e8dfd4] mt-1">Argon2id (Salted)</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="tv-mono text-[10px] uppercase text-[#819096]">MongoDB User ID</dt>
                <dd className="font-mono text-xs text-slate-300 mt-1 break-all">{user?.id}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Right: Active Security Gates & Quick Actions */}
        <div className="lg:col-span-7 tv-scan-panel p-7 space-y-6 flex flex-col justify-between">
          <div className="space-y-4 relative z-10">
            <div className="flex items-center justify-between">
              <h2 className="tv-mono text-xs uppercase text-[#9fc4c5] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> Active Security Envelope
              </h2>
              <Link
                to="/security"
                className="tv-mono text-[10px] uppercase text-[#9cd9dc] hover:underline inline-flex items-center gap-1"
              >
                Full Threat Model <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="divide-y divide-[rgba(216,220,213,0.14)] border-y border-[rgba(216,220,213,0.14)]">
              {gates.map((g) => (
                <div key={g.code} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="tv-mono px-2 py-0.5 bg-blue-600/20 text-[#9cd9dc] font-bold">
                      {g.code}
                    </span>
                    <span className="text-[#e8dfd4]">{g.label}</span>
                  </div>
                  <span className="tv-mono text-[10px] text-emerald-300">{g.status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 relative z-10">
            <Link
              to="/documents"
              className="flex items-center justify-between p-3.5 bg-[#051016] border border-[rgba(216,220,213,0.2)] hover:border-[#9cd9dc] text-xs transition"
            >
              <span className="inline-flex items-center gap-2 text-[#e8dfd4]">
                <FolderLock className="w-4 h-4 text-[#9cd9dc]" /> My Documents
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#819096]" />
            </Link>
            <Link
              to="/audit"
              className="flex items-center justify-between p-3.5 bg-[#051016] border border-[rgba(216,220,213,0.2)] hover:border-[#9cd9dc] text-xs transition"
            >
              <span className="inline-flex items-center gap-2 text-[#e8dfd4]">
                <FileClock className="w-4 h-4 text-[#9cd9dc]" /> Audit Logs
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#819096]" />
            </Link>
            <Link
              to="/security"
              className="flex items-center justify-between p-3.5 bg-[#051016] border border-[rgba(216,220,213,0.2)] hover:border-[#9cd9dc] text-xs transition"
            >
              <span className="inline-flex items-center gap-2 text-[#e8dfd4]">
                <Lock className="w-4 h-4 text-[#9cd9dc]" /> Verify Chain
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#819096]" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
