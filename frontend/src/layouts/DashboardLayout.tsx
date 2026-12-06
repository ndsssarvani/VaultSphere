import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  FolderLock,
  Share2,
  FileClock,
  UserCog,
  LogOut,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VaultBackdrop } from '../components/VaultBackdrop';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { to: '/documents', label: 'My Documents', shortLabel: 'Files', icon: FolderLock },
  { to: '/shared', label: 'Shared With Me', shortLabel: 'Shared', icon: Share2 },
  { to: '/audit', label: 'Audit Logs', shortLabel: 'Audit', icon: FileClock },
  { to: '/security', label: 'Security', shortLabel: 'Gates', icon: ShieldCheck },
  { to: '/profile', label: 'Profile & Security', shortLabel: 'Profile', icon: UserCog },
];

export const DashboardLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-clip bg-[#050c11] text-[#e8dfd4] flex flex-col">
      <VaultBackdrop />

      {/* Top Header (Desktop: single row with nav; Mobile: clean brand + user menu) */}
      <header className="sticky top-0 z-30 w-full max-w-full bg-slate-900 border-b border-slate-800 px-4 sm:px-6 xl:px-8 py-4 min-h-[76px] flex items-center justify-between gap-4 xl:gap-6">
        <NavLink
          to="/dashboard"
          className="shrink-0 flex items-center gap-2.5 tv-mono text-xs xl:text-sm tracking-[0.2em] xl:tracking-[0.28em] text-white"
        >
          <svg
            viewBox="0 0 40 60"
            className="w-5 h-8 fill-none stroke-current"
            strokeWidth="1"
            aria-hidden="true"
          >
            <ellipse cx="20" cy="29" rx="15" ry="18" />
            <ellipse cx="20" cy="29" rx="11" ry="18" />
            <path d="M20 2v56M24 9v40M16 12v35" />
          </svg>
          <span>VAULTSPHERE</span>
        </NavLink>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center justify-center flex-nowrap gap-1.5 xl:gap-3 min-w-0" aria-label="Primary">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `tv-mono uppercase whitespace-nowrap inline-flex items-center gap-1.5 px-2 xl:px-2.5 py-1.5 text-[10px] xl:text-[11px] transition border-b ${
                  isActive
                    ? 'border-[#9cd9dc] text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Right User Dropdown (click name/email for Profile & Log Out) */}
        <div ref={userMenuRef} className="relative ml-auto lg:ml-0 shrink-0 min-w-0">
          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 hover:bg-slate-800/70 hover:border-slate-700 px-3 py-1.5 transition cursor-pointer"
          >
            <div className="text-right text-xs min-w-0">
              <div className="font-semibold text-white truncate max-w-[120px] xl:max-w-[180px]">
                {user?.name}
              </div>
              <div className="text-slate-400 tv-mono text-[10px] hidden sm:block truncate max-w-[150px] xl:max-w-[210px]">
                {user?.email}
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                userMenuOpen ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {userMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-60 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl py-1.5 z-50"
            >
              <div className="px-3.5 py-2 border-b border-slate-800">
                <div className="text-xs font-semibold text-white truncate">{user?.name}</div>
                <div className="text-[11px] tv-mono text-slate-400 truncate">{user?.email}</div>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setUserMenuOpen(false);
                  navigate('/profile');
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white transition cursor-pointer text-left"
              >
                <UserCog className="w-3.5 h-3.5 text-cyan-400" />
                Profile &amp; Security
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-red-300 hover:bg-red-500/10 hover:text-red-200 transition cursor-pointer text-left"
              >
                <LogOut className="w-3.5 h-3.5" />
                Log Out
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content (full screen width, extra bottom padding on mobile for fixed app tab bar) */}
      <main className="relative z-10 flex-1 w-full min-w-0 overflow-x-clip px-4 sm:px-8 lg:px-10 py-5 sm:py-7 pb-24 lg:pb-8">
        <Outlet />
      </main>

      {/* Desktop Footer */}
      <footer className="relative z-10 hidden lg:flex px-6 sm:px-10 py-4 border-t border-[rgba(216,220,213,0.14)] flex-wrap items-center justify-between gap-4 tv-mono text-[10px] uppercase tracking-[0.18em] text-[#819096]">
        <span>VAULTSPHERE // ZERO-TRUST DOCUMENT PROTOCOL</span>
        <span>PRIVATE STORAGE · INSTANT REVOCATION · APPEND-ONLY LEDGER</span>
      </footer>

      {/* Mobile Bottom App Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#071219]/95 backdrop-blur-md border-t border-[rgba(216,220,213,0.2)] grid grid-cols-6"
      >
        {navItems.map(({ to, shortLabel, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] tv-mono uppercase transition ${
                isActive ? 'text-[#9cd9dc] border-t-2 border-[#9cd9dc]' : 'text-[#819096]'
              }`
            }
          >
            <Icon className="w-4 h-4" />
            <span>{shortLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
