import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Download,
  Upload,
  Share2,
  Eye,
  ShieldAlert,
  Clock,
  Trash2,
  FileClock,
} from 'lucide-react';
import { api, AuditIntegrity, AuditLogEntry } from '../api/client';
import { ExpiryBadge } from '../components/ExpiryBadge';

interface HistoryResponse {
  document: {
    id: string;
    title: string;
    filename?: string;
    expires_at?: string | null;
    expiry_status?: 'ACTIVE' | 'EXPIRED';
    deleted?: boolean;
  } | null;
  logs: AuditLogEntry[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  integrity: AuditIntegrity;
}

function getActionMeta(action: string) {
  switch (action) {
    case 'upload':
      return { label: 'DOCUMENT UPLOADED', Icon: Upload, color: 'text-cyan-300' };
    case 'share':
      return { label: 'DOCUMENT SHARED', Icon: Share2, color: 'text-blue-300' };
    case 'PERMISSION_UPDATED':
      return { label: 'PERMISSION UPDATED', Icon: Share2, color: 'text-amber-300' };
    case 'view':
      return { label: 'DOCUMENT VIEWED', Icon: Eye, color: 'text-emerald-300' };
    case 'download':
      return { label: 'DOCUMENT DOWNLOADED', Icon: Download, color: 'text-emerald-300' };
    case 'revoke':
      return { label: 'ACCESS REVOKED', Icon: ShieldAlert, color: 'text-red-300' };
    case 'ACCESS_DENIED':
      return { label: 'ACCESS DENIED', Icon: ShieldAlert, color: 'text-red-400' };
    case 'DOCUMENT_EXPIRY_SET':
    case 'DOCUMENT_EXPIRY_EXTENSION':
    case 'DOCUMENT_EXPIRED':
      return { label: action.replace(/_/g, ' '), Icon: Clock, color: 'text-amber-300' };
    case 'delete':
      return { label: 'DOCUMENT DELETED', Icon: Trash2, color: 'text-red-300' };
    default:
      return { label: action.toUpperCase(), Icon: FileClock, color: 'text-slate-300' };
  }
}

export const DocumentHistoryPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [category, setCategory] = useState('all');
  const [datePreset, setDatePreset] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        category,
        datePreset,
        page: String(page),
        limit: '20',
      });
      if (search.trim()) params.set('search', search.trim());
      const res = await api<HistoryResponse>(`/api/audit/documents/${id}?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load document history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [id, category, datePreset, page]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/documents"
            className="tv-mono inline-flex items-center gap-1.5 text-xs uppercase text-slate-400 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to My Documents
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-white">
              Document History &mdash; {data?.document?.title || id}
            </h1>
            {data?.document?.expiry_status && (
              <ExpiryBadge
                expiresAt={data.document.expires_at ?? null}
                expiryStatus={data.document.expiry_status}
              />
            )}
          </div>
          <p className="tv-mono text-[11px] text-slate-400">DOCUMENT ID: {id}</p>
        </div>

        {data && (
          <a
            href={`/api/audit/documents/${id}/export`}
            className="tv-mono uppercase inline-flex items-center gap-2 bg-blue-600 px-4 py-2 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV Report
          </a>
        )}
      </div>

      {/* Integrity Banner */}
      {data?.integrity && (
        <div
          className={`flex items-center gap-2.5 text-xs px-4 py-3 border ${
            data.integrity.valid
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/15 border-red-500/40 text-red-200'
          }`}
        >
          {data.integrity.valid ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                <strong>Verified</strong> &mdash; SHA-256 hash chain intact across all{' '}
                {data.integrity.totalEntries} audit entries.
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>AUDIT INTEGRITY WARNING</strong> &mdash; Inconsistency detected at sequence #
                {data.integrity.brokenAtSeq}.
              </span>
            </>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center gap-3">
        <select
          value={category}
          onChange={(e) => { setCategory(e.target.value); setPage(1); }}
          className="bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Events</option>
          <option value="uploads">Uploads</option>
          <option value="views">Views</option>
          <option value="downloads">Downloads</option>
          <option value="shares">Shares</option>
          <option value="permissions">Permission Changes</option>
          <option value="revocations">Revocations</option>
          <option value="expiry">Expiry Events</option>
          <option value="deletions">Deletion Events</option>
          <option value="success">Successful Actions</option>
          <option value="denied">Denied Actions</option>
        </select>

        <select
          value={datePreset}
          onChange={(e) => { setDatePreset(e.target.value); setPage(1); }}
          className="bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Time</option>
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>

        <form
          onSubmit={(e) => { e.preventDefault(); setPage(1); loadHistory(); }}
          className="flex items-center gap-2 flex-1 min-w-[200px]"
        >
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, recipient email, or Event ID..."
            className="w-full bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="tv-mono uppercase px-3 py-2 text-xs bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
          >
            Search
          </button>
        </form>
      </div>

      {/* Timeline */}
      <div className="bg-slate-900 border border-slate-800 p-6">
        {loading ? (
          <p className="text-sm text-slate-400 text-center py-8">Loading lifecycle history...</p>
        ) : error ? (
          <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm p-4">
            {error}
          </div>
        ) : !data || data.logs.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">
            No matching lifecycle events recorded for this document.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-slate-800/70">
              {data.logs.map((log) => {
                const { label, Icon, color } = getActionMeta(log.action);
                const dt = new Date(log.timestamp);
                const isDenied = log.result === 'DENIED';
                return (
                  <div key={log.id} className="py-4 flex items-start gap-4">
                    <div className={`mt-0.5 p-2 bg-slate-950 border border-slate-800 ${color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="tv-mono text-xs font-semibold text-white">{label}</span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              isDenied
                                ? 'bg-red-500/15 text-red-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {log.result || 'SUCCESS'}
                          </span>
                        </div>
                        <span className="tv-mono text-[11px] text-slate-400">
                          {dt.toLocaleDateString()} &middot; {dt.toLocaleTimeString()}
                        </span>
                      </div>

                      <div className="text-xs text-slate-300">
                        Actor: <strong>{log.actor_email || 'System'}</strong>
                        {log.target_user_email && (
                          <>
                            {' '}&bull; Recipient: <strong>{log.target_user_email}</strong>
                          </>
                        )}
                      </div>

                      {log.details && (
                        <div className="text-xs text-slate-400 font-mono break-all">
                          {log.details}
                        </div>
                      )}

                      <div className="tv-mono text-[10px] text-slate-500">
                        SEQ #{log.seq} &middot; EVENT ID: {log.id}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {data.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-800 text-xs">
                <span className="text-slate-400">
                  Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total}{' '}
                  events)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-3 py-1.5 bg-slate-800 disabled:opacity-40 text-white cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= data.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1.5 bg-slate-800 disabled:opacity-40 text-white cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
