import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  FolderLock,
  Share2,
  FileClock,
  UserCog,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VaultBackdrop } from '../components/VaultBackdrop';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/documents', label: 'My Documents', icon: FolderLock },
  { to: '/shared', label: 'Shared With Me', icon: Share2 },
  { to: '/audit', label: 'Audit Logs', icon: FileClock },
  { to: '/security', label: 'Security', icon: ShieldCheck },
  { to: '/profile', label: 'Profile & Security', icon: UserCog },
];

export const DashboardLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="relative min-h-screen bg-[#050c11] text-[#e8dfd4] flex flex-col">
      <VaultBackdrop />
      <header className="relative z-10 bg-slate-900 border-b border-slate-800 px-6 sm:px-10 py-4 flex flex-wrap items-center justify-between gap-4">
        <NavLink to="/dashboard" className="flex items-center gap-3 tv-mono text-sm tracking-[0.35em] text-white">
          <svg viewBox="0 0 40 60" className="w-6 h-9 fill-none stroke-current" strokeWidth="1" aria-hidden="true">
            <ellipse cx="20" cy="29" rx="15" ry="18" />
            <ellipse cx="20" cy="29" rx="11" ry="18" />
            <path d="M20 2v56M24 9v40M16 12v35" />
          </svg>
          <span>TRUSTVΛULT</span>
        </NavLink>

        <nav className="flex flex-wrap items-center gap-2" aria-label="Primary">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `tv-mono uppercase inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] transition border-b ${
                  isActive
                    ? 'border-[#9cd9dc] text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <div className="text-right text-xs hidden sm:block">
            <div className="font-semibold text-white">{user?.name}</div>
            <div className="text-slate-400 tv-mono text-[10px]">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="tv-mono uppercase inline-flex items-center gap-1.5 text-[11px] text-white border border-[#c9ccc8]/60 hover:bg-[#e8dfd4] hover:text-[#050c11] px-4 py-1.5 rounded-full transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log Out
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-6 sm:px-10 py-7">
        <Outlet />
      </main>

      <footer className="relative z-10 px-6 sm:px-10 py-4 border-t border-[rgba(216,220,213,0.14)] flex flex-wrap items-center justify-between gap-4 tv-mono text-[10px] uppercase tracking-[0.18em] text-[#819096]">
        <span>TRUSTVΛULT // ZERO-TRUST DOCUMENT PROTOCOL</span>
        <span>PRIVATE STORAGE · INSTANT REVOCATION · APPEND-ONLY LEDGER</span>
      </footer>
    </div>
  );
};
