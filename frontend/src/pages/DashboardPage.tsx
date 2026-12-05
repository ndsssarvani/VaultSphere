import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderLock, Share2, Users, Activity, Upload, ArrowRight } from 'lucide-react';
import { api, AuditLogEntry, OwnedDocument, SharedDocument } from '../api/client';
import { useAuth } from '../context/AuthContext';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [recentAudit, setRecentAudit] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api<{ owned: OwnedDocument[]; shared: SharedDocument[] }>('/api/documents'),
      api<{ logs: AuditLogEntry[] }>('/api/audit?limit=8'),
    ])
      .then(([docs, audit]) => {
        setOwned(docs.owned);
        setShared(docs.shared);
        setRecentAudit(audit.logs);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const sharedByMeCount = owned.filter((d) => d.share_count > 0).length;
  const activeGrantsCount = owned.reduce((acc, d) => acc + d.share_count, 0);

  const stats = [
    { label: 'Uploaded Documents', value: owned.length, icon: FolderLock, to: '/documents' },
    { label: 'Shared With Others', value: sharedByMeCount, icon: Users, to: '/documents' },
    { label: 'Shared With Me', value: shared.length, icon: Share2, to: '/shared' },
    { label: 'Active Permissions', value: activeGrantsCount, icon: Activity, to: '/audit' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Welcome back, {user?.name}</h1>
          <p className="text-sm text-slate-400">
            Real-time overview of your private vault, shared access, and audit events.
          </p>
        </div>
        <Link
          to="/documents"
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg"
        >
          <Upload className="w-4 h-4" />
          Upload Document
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, icon: Icon, to }) => (
          <Link
            key={label}
            to={to}
            className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl p-5 flex items-center justify-between transition"
          >
            <div>
              <p className="text-xs text-slate-400">{label}</p>
              <p className="text-2xl font-bold text-white mt-1">{loading ? '—' : value}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center text-cyan-400">
              <Icon className="w-5 h-5" />
            </div>
          </Link>
        ))}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Recent Audit Activity</h2>
          <Link
            to="/audit"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:underline"
          >
            View Full Audit Trail <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentAudit.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No document activity recorded yet. Upload a document to get started.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {recentAudit.map((entry) => (
              <div key={entry.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2 py-0.5 rounded-full font-semibold bg-slate-800 text-slate-200 uppercase">
                    {entry.action}
                  </span>
                  <span className="text-slate-200 truncate">
                    {entry.document_title || 'Account event'}
                  </span>
                  <span className="text-slate-400 truncate">by {entry.actor_email || 'system'}</span>
                </div>
                <span className="text-slate-500 whitespace-nowrap">
                  {new Date(entry.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
