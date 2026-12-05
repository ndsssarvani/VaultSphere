import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { api, AuditLogEntry, OwnedDocument } from '../api/client';

interface AuditPanelProps {
  ownedDocs: OwnedDocument[];
  initialDocId?: string;
}

export const AuditPanel: React.FC<AuditPanelProps> = ({ ownedDocs, initialDocId = '' }) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [docFilter, setDocFilter] = useState(initialDocId);
  const [actionFilter, setActionFilter] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    totalEntries: number;
    brokenAtSeq: number | null;
  } | null>(null);

  const loadLogs = async () => {
    const params = new URLSearchParams();
    if (docFilter) params.set('documentId', docFilter);
    if (actionFilter) params.set('action', actionFilter);
    const data = await api<{ logs: AuditLogEntry[] }>(`/api/audit?${params.toString()}`);
    setLogs(data.logs);
  };

  useEffect(() => {
    setDocFilter(initialDocId);
  }, [initialDocId]);

  useEffect(() => {
    loadLogs().catch(() => {});
  }, [docFilter, actionFilter]);

  const handleVerify = async () => {
    const res = await api<{ valid: boolean; totalEntries: number; brokenAtSeq: number | null }>(
      '/api/audit/verify'
    );
    setVerifyResult(res);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Immutable Audit Trail</h2>
          <p className="text-xs text-slate-400">
            Append-only security ledger enforced by database triggers and SHA-256 hash chaining.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={docFilter}
            onChange={(e) => setDocFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="">All My Documents</option>
            {ownedDocs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="">All Actions</option>
            {[
              'upload',
              'share',
              'revoke',
              'view',
              'download',
              'delete',
              'login',
              'DOCUMENT_EXPIRY_SET',
              'DOCUMENT_EXPIRY_EXTENSION',
              'DOCUMENT_EXPIRED',
            ].map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleVerify}
            className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white px-3 py-1.5 rounded-lg cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
            Verify Hash Chain
          </button>
        </div>
      </div>

      {verifyResult && (
        <div
          className={`flex items-center gap-2 text-xs px-3 py-2 rounded-lg border ${
            verifyResult.valid
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {verifyResult.valid ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Hash chain verified: all {verifyResult.totalEntries} audit entries are intact.
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Tampering detected at sequence #{verifyResult.brokenAtSeq}!</span>
            </>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">No audit events recorded yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="py-2.5 px-2">Event ID</th>
                <th className="py-2.5 px-2">When</th>
                <th className="py-2.5 px-2">Actor</th>
                <th className="py-2.5 px-2">Action</th>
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
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        log.action === 'revoke' || log.action === 'delete'
                          ? 'bg-red-500/15 text-red-300'
                          : log.action === 'view' || log.action === 'download'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-blue-500/15 text-blue-300'
                      }`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-xs text-slate-200">
                    {log.document_title || log.document_id || '—'}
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
    </div>
  );
};
