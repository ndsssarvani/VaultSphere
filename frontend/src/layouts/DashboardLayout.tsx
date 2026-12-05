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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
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

      <main className="flex-1 max-w-6xl w-full mx-auto p-6">
        <Outlet />
      </main>
    </div>
  );
};
