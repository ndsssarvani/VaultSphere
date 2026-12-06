import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, UserPlus, ShieldAlert } from 'lucide-react';
import { api, OwnedDocument, ShareGrant } from '../api/client';
import { ExpiryBadge } from './ExpiryBadge';

interface ShareModalProps {
  doc: OwnedDocument;
  onClose: () => void;
  onUpdated: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ doc, onClose, onUpdated }) => {
  const [shares, setShares] = useState<ShareGrant[]>([]);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<'view' | 'download'>('view');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchShares = async () => {
    const data = await api<{ shares: ShareGrant[] }>(`/api/documents/${doc.id}/shares`);
    setShares(data.shares);
  };

  useEffect(() => {
    fetchShares().catch((err) => setError(err.message));
  }, [doc.id]);

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api(`/api/documents/${doc.id}/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, permission }),
      });
      setEmail('');
      await fetchShares();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share');
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async (userId: string) => {
    setError(null);
    try {
      await api(`/api/documents/${doc.id}/shares/${userId}`, { method: 'DELETE' });
      await fetchShares();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke');
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-white">Manage Access</h3>
            <div className="flex items-center gap-2 mt-1">
              <p className="text-sm text-slate-400">{doc.title}</p>
              <ExpiryBadge expiresAt={doc.expires_at} expiryStatus={doc.expiry_status} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleShare} className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="colleague@company.com"
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <select
            value={permission}
            onChange={(e) => setPermission(e.target.value as 'view' | 'download')}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
          >
            <option value="view">View Only</option>
            <option value="download">Can Download</option>
          </select>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Share
          </button>
        </form>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-lg px-3 py-2 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Active Recipients
          </h4>
          {shares.length === 0 ? (
            <p className="text-sm text-slate-500 py-3">Private — not shared with anyone.</p>
          ) : (
            <div className="divide-y divide-slate-800">
              {shares.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{s.name}</p>
                    <p className="text-xs text-slate-400 truncate">{s.email}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        s.permission === 'download'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {s.permission === 'download' ? 'Can Download' : 'View Only'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRevoke(s.user_id)}
                      className="px-2.5 py-1 rounded-md text-xs font-semibold bg-red-500/15 text-red-300 hover:bg-red-500/25 border border-red-500/30 cursor-pointer"
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
