import React, { useEffect, useState } from 'react';
import { Eye, Download } from 'lucide-react';
import { api, SharedDocument } from '../api/client';
import { ViewerModal } from '../components/ViewerModal';
import { ExpiryBadge } from '../components/ExpiryBadge';

export const SharedWithMePage: React.FC = () => {
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [permFilter, setPermFilter] = useState<'all' | 'view' | 'download'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewDocId, setViewDocId] = useState<string | null>(null);

  const loadShared = async () => {
    const data = await api<{ shared: SharedDocument[] }>('/api/documents');
    setShared(data.shared);
  };

  useEffect(() => {
    loadShared().catch(() => {});
  }, []);

  const filtered = shared.filter((d) => {
    const matchesPerm = permFilter === 'all' || d.permission === permFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.owner_email.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesPerm && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Shared With Me</h1>
        <p className="text-sm text-slate-400">
          Documents shared with your account. Expiry and permissions are enforced on the server.
        </p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300">
            {filtered.length} shared
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or owner..."
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white w-52"
            />
            <select
              value={permFilter}
              onChange={(e) => setPermFilter(e.target.value as 'all' | 'view' | 'download')}
              className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              <option value="all">All Permissions</option>
              <option value="view">View Only</option>
              <option value="download">Can Download</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">
            No documents have been shared with you.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-2.5 px-2">Document</th>
                  <th className="py-2.5 px-2">Owner</th>
                  <th className="py-2.5 px-2">Permission</th>
                  <th className="py-2.5 px-2">Availability</th>
                  <th className="py-2.5 px-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((doc) => {
                  const expired = doc.expiry_status === 'EXPIRED';
                  return (
                    <tr key={doc.id} className={expired ? 'opacity-65' : ''}>
                      <td className="py-3 px-2">
                        <div className="font-medium text-white">{doc.title}</div>
                        <div className="text-xs text-slate-400">{doc.filename}</div>
                      </td>
                      <td className="py-3 px-2 text-xs text-slate-300">
                        {doc.owner_name} &lt;{doc.owner_email}&gt;
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            doc.permission === 'download'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {doc.permission === 'download' ? 'Can Download' : 'View Only'}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <ExpiryBadge expiresAt={doc.expires_at} expiryStatus={doc.expiry_status} />
                      </td>
                      <td className="py-3 px-2">
                        {expired ? (
                          <span className="text-xs text-slate-500">Unavailable (Expired)</span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewDocId(doc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>
                            {doc.permission === 'download' && (
                              <a
                                href={`/api/documents/${doc.id}/download`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200"
                              >
                                <Download className="w-3.5 h-3.5" /> Download
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {viewDocId && <ViewerModal docId={viewDocId} onClose={() => setViewDocId(null)} />}
    </div>
  );
};
