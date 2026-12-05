import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, LogOut, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Profile &amp; Security</h1>
        <p className="text-sm text-slate-400">
          Your server-verified identity and active session controls.
        </p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-cyan-400" /> Account Details
        </h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-slate-400">Full Name</dt>
            <dd className="font-medium text-white mt-0.5">{user?.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Email</dt>
            <dd className="font-medium text-white mt-0.5">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Role</dt>
            <dd className="mt-0.5">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-200 uppercase">
                {user?.role}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">User ID</dt>
            <dd className="font-mono text-xs text-slate-300 mt-1">{user?.id}</dd>
          </div>
        </dl>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" /> Security Controls Active
        </h2>
        <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
          <li>Argon2id password hashing with per-user salts</li>
          <li>Server-side MongoDB session store with HttpOnly cookie &amp; login regeneration</li>
          <li>Server-enforced authorization and immediate revocation on every file request</li>
          <li>SHA-256 hash-chained, append-only audit trail</li>
        </ul>

        <div className="pt-3">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            End Current Session (Log Out)
          </button>
        </div>
      </div>
    </div>
  );
};
