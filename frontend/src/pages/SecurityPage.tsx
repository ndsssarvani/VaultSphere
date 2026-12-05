import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, AlertTriangle, Lock } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { VaultBackdrop } from '../components/VaultBackdrop';

const GATES = [
  {
    code: 'G1',
    title: 'Server-Side Authorization',
    desc: 'Every document metadata, view, and download request verifies session identity, ObjectId validity, ownership or active grant (revoked_at: null), and permission level.',
  },
  {
    code: 'G2',
    title: 'Immediate Revocation',
    desc: 'Revoking sets revoked_at immediately, sends Cache-Control: no-store, and blocks previously copied links or document IDs on the very next request.',
  },
  {
    code: 'G4',
    title: 'Owner-Only Control',
    desc: 'Only the document owner (or admin) can share, change permissions, revoke access, or delete a document. Recipients receive 403 Forbidden.',
  },
  {
    code: 'G5',
    title: 'Tamper-Evident Audit Trail',
    desc: 'Every security action writes one SHA-256 hash-chained entry. HTTP mutations return 405 and Mongoose hooks reject updates/deletes.',
  },
];

const THREATS = [
  {
    id: 'T1',
    threat: 'IDOR / Document ID Guessing',
    mitigation: 'resolveDocumentAccess() validates ObjectId & checks owner or active grant on every request (403/404).',
  },
  {
    id: 'T2',
    threat: 'Direct Storage / Public Bucket Access',
    mitigation: 'Private S3-compatible / local storage outside static routes under UUID keys; no public or presigned URLs.',
  },
  {
    id: 'T3',
    threat: 'Permission Escalation (VIEW → DOWNLOAD)',
    mitigation: '/download enforces permission === "download"; Zod-validated /shares enforces owner-only control.',
  },
  {
    id: 'T4',
    threat: 'Stale Links After Revocation',
    mitigation: 'revoked_at checked per request + Cache-Control: no-store, no-cache, must-revalidate, private.',
  },
  {
    id: 'T5',
    threat: 'Audit Snooping & Tampering',
    mitigation: 'Owner/admin scoping (403 for non-owners), HTTP 405, Mongoose pre-hooks, and SHA-256 hash chaining.',
  },
  {
    id: 'T6',
    threat: 'Brute-Force, CSRF & Spoofed Uploads',
    mitigation: 'Argon2id, login session regeneration, rate limiting (429), Origin CSRF guard, and magic-byte validation.',
  },
];

export const SecurityPage: React.FC = () => {
  const { user } = useAuth();
  const [verifyRes, setVerifyRes] = useState<{
    valid: boolean;
    totalEntries: number;
    brokenAtSeq: number | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async () => {
    setError(null);
    try {
      const res = await api<{ valid: boolean; totalEntries: number; brokenAtSeq: number | null }>(
        '/api/audit/verify'
      );
      setVerifyRes(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  return (
    <div className="relative min-h-screen bg-[#050c11] text-[#e8dfd4] p-6 sm:p-10">
      <VaultBackdrop />
      <div className="relative z-10 max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-cyan-400" />
              Security Architecture &amp; Threat Model
            </h1>
            <p className="text-sm text-slate-400">
              Hard security gates (G1–G5), threat mitigations, and live hash-chain verification.
            </p>
          </div>
          <Link
            to={user ? '/dashboard' : '/'}
            className="text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 rounded-lg"
          >
            {user ? 'Back to Dashboard' : 'Back to Home'}
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {GATES.map((g) => (
            <div key={g.code} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-blue-600/20 text-blue-300 text-xs font-bold">
                  {g.code}
                </span>
                <h2 className="font-semibold text-white text-sm">{g.title}</h2>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{g.desc}</p>
            </div>
          ))}
        </div>

        {user && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-cyan-400" /> Live Audit Chain Verification
              </h2>
              <p className="text-xs text-slate-400">
                Recomputes SHA-256 hashes across all audit entries in sequence order.
              </p>
            </div>
            <button
              type="button"
              onClick={handleVerify}
              className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
            >
              Run Integrity Check
            </button>

            {verifyRes && (
              <div
                className={`w-full flex items-center gap-2 text-xs px-3 py-2 rounded-lg border ${
                  verifyRes.valid
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}
              >
                {verifyRes.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Verified: all {verifyRes.totalEntries} audit entries form an unbroken SHA-256 chain.
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Tampering detected at sequence #{verifyRes.brokenAtSeq}!</span>
                  </>
                )}
              </div>
            )}

            {error && (
              <div className="w-full text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                {error}
              </div>
            )}
          </div>
        )}

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Mitigated Threat Matrix</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase">
                  <th className="py-2 px-2">ID</th>
                  <th className="py-2 px-2">Threat</th>
                  <th className="py-2 px-2">Server-Side Mitigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {THREATS.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-2 font-mono text-cyan-400">{t.id}</td>
                    <td className="py-2.5 px-2 font-medium text-white">{t.threat}</td>
                    <td className="py-2.5 px-2 text-slate-300">{t.mitigation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 pt-1">
            Residual risk boundary: Once an authorized recipient views or downloads a file, software
            cannot prevent external screenshots or local copies; TrustVault guarantees immediate
            server-side access termination upon revocation.
          </p>
        </div>
      </div>
    </div>
  );
};
