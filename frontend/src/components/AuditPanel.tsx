import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { api, AuditIntegrity, AuditLogEntry, OwnedDocument } from '../api/client';

interface AuditPanelProps {
  ownedDocs: OwnedDocument[];
  initialDocId?: string;
}

export const AuditPanel: React.FC<AuditPanelProps> = ({ ownedDocs, initialDocId = '' }) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [docFilter, setDocFilter] = useState(initialDocId);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [datePreset, setDatePreset] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [verifyResult, setVerifyResult] = useState<AuditIntegrity | null>(null);

  const loadLogs = async () => {
    const params = new URLSearchParams({
      category: categoryFilter,
      datePreset,
      page: String(page),
      limit: '20',
    });
    if (docFilter) params.set('documentId', docFilter);
    if (search.trim()) params.set('search', search.trim());
    const data = await api<{
      logs: AuditLogEntry[];
      pagination: { page: number; total: number; totalPages: number };
      integrity: AuditIntegrity;
    }>(`/api/audit?${params.toString()}`);
    setLogs(data.logs);
    setPagination(data.pagination);
    setVerifyResult(data.integrity);
  };

  useEffect(() => {
    setDocFilter(initialDocId);
  }, [initialDocId]);

  useEffect(() => {
    loadLogs().catch(() => {});
  }, [docFilter, categoryFilter, datePreset, page]);

  const handleVerify = async () => {
    const res = await api<AuditIntegrity>('/api/audit/verify');
    setVerifyResult(res);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Immutable Audit Trail</h2>
          <p className="text-xs text-slate-400">
            Append-only security ledger enforced by database hooks and SHA-256 hash chaining.
          </p>
        </div>

        <button
          type="button"
          onClick={handleVerify}
          className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white px-3 py-1.5 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
          Verify Hash Chain
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={docFilter}
          onChange={(e) => { setDocFilter(e.target.value); setPage(1); }}
          className="bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white"
        >
          <option value="">All My Documents</option>
          {ownedDocs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          className="bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white"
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
          <option value="success">Successful</option>
          <option value="denied">Denied</option>
        </select>

        <select
          value={datePreset}
          onChange={(e) => { setDatePreset(e.target.value); setPage(1); }}
          className="bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white"
        >
          <option value="all">All Time</option>
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>

        <form
          onSubmit={(e) => { e.preventDefault(); setPage(1); loadLogs().catch(() => {}); }}
          className="flex items-center gap-2 flex-1 min-w-[200px]"
        >
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search doc, email, or Event ID..."
            className="w-full bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs bg-slate-800 text-white cursor-pointer"
          >
            Search
          </button>
        </form>
      </div>

      {verifyResult && (
        <div
          className={`flex items-center gap-2 text-xs px-3 py-2 border ${
            verifyResult.valid
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/15 border-red-500/40 text-red-200'
          }`}
        >
          {verifyResult.valid ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Verified: all {verifyResult.totalEntries} audit entries are intact.
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                AUDIT INTEGRITY WARNING: Tampering detected at sequence #{verifyResult.brokenAtSeq}!
              </span>
            </>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">No audit events recorded yet.</p>
        ) : (
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="py-2.5 px-2">Event ID</th>
                <th className="py-2.5 px-2">When</th>
                <th className="py-2.5 px-2">Actor</th>
                <th className="py-2.5 px-2">Action</th>
                <th className="py-2.5 px-2">Result</th>
                <th className="py-2.5 px-2">Document</th>
                <th className="py-2.5 px-2">Target / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 px-2 font-mono text-xs text-slate-500" title={log.id}>
                    {log.id.slice(0, 8)}
                  </td>
                  <td className="py-2.5 px-2 text-xs text-slate-400 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-2 text-xs text-slate-200">
                    {log.actor_email || 'system'}
                  </td>
                  <td className="py-2.5 px-2">
                    <span
                      className={`px-2 py-0.5 text-xs font-semibold ${
                        log.action === 'revoke' ||
                        log.action === 'delete' ||
                        log.action === 'ACCESS_DENIED'
                          ? 'bg-red-500/15 text-red-300'
                          : log.action === 'view' || log.action === 'download'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-blue-500/15 text-blue-300'
                      }`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-xs">
                    <span
                      className={
                        log.result === 'DENIED' ? 'text-red-300 font-semibold' : 'text-emerald-300'
                      }
                    >
                      {log.result || 'SUCCESS'}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-xs text-slate-200">
                    {log.document_id ? (
                      <Link
                        to={`/documents/${log.document_id}/history`}
                        className="text-cyan-300 hover:underline"
                      >
                        {log.document_title || log.document_id}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-xs text-slate-400">
                    {log.target_user_email ? `Target: ${log.target_user_email}` : ''}
                    {log.target_user_email && log.details ? ' · ' : ''}
                    {log.details || (!log.target_user_email ? '—' : '')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs">
          <span className="text-slate-400">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 bg-slate-800 disabled:opacity-40 text-white cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 bg-slate-800 disabled:opacity-40 text-white cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
