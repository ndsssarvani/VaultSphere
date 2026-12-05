import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Eye, ZapOff, FileCheck2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();

  const highlights = [
    {
      icon: Lock,
      title: 'Private by Default',
      desc: 'Every uploaded file is stored in private object storage with zero public URLs until explicitly shared.',
    },
    {
      icon: Eye,
      title: 'View vs. Download Control',
      desc: 'Grant View-Only or Can-Download access. Server-side checks block unauthorized downloads.',
    },
    {
      icon: ZapOff,
      title: 'Immediate Revocation',
      desc: 'Revoking a recipient terminates access instantly — previously copied links stop working at once.',
    },
    {
      icon: FileCheck2,
      title: 'Tamper-Evident Audit Trail',
      desc: 'Every login, upload, share, view, download, and revoke is SHA-256 hash-chained in an append-only ledger.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800/80 bg-slate-900/70 backdrop-blur px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="font-bold text-lg text-white">TrustVault</span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              to="/security"
              className="text-sm font-semibold text-slate-300 hover:text-white px-3 py-2"
            >
              Security
            </Link>
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg"
              >
                Open Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-sm font-semibold text-slate-300 hover:text-white px-3 py-2"
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-5xl mx-auto px-6 py-20 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-300 text-xs font-semibold">
            Server-Enforced Document Security
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
            Secure Documents. Controlled Access. Complete Accountability.
          </h1>
          <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto">
            Upload confidential files privately, share them with specific colleagues at View or
            Download permission levels, revoke access immediately, and verify every action in an
            append-only audit trail.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to={user ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold px-6 py-3 rounded-xl text-sm"
            >
              {user ? 'Go to Dashboard' : 'Get Started Free'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            {!user && (
              <Link
                to="/login"
                className="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold px-6 py-3 rounded-xl text-sm"
              >
                Log In to Vault
              </Link>
            )}
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-6 pb-20 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {highlights.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-3"
            >
              <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center text-cyan-400">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="font-semibold text-white">{title}</h2>
              <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 px-6 text-center text-xs text-slate-500">
        TrustVault &mdash; Secure Document Sharing &amp; Tamper-Evident Audit Management
      </footer>
    </div>
  );
};
