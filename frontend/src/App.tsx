import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Upload,
  Eye,
  Download,
  Share2,
  Trash2,
  FileClock,
  LogOut,
  Lock,
} from 'lucide-react';
import { api, OwnedDocument, SharedDocument, User } from './api/client';
import { AuthView } from './components/AuthView';
import { ShareModal } from './components/ShareModal';
import { ViewerModal } from './components/ViewerModal';
import { AuditPanel } from './components/AuditPanel';

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<'owned' | 'shared' | 'audit'>('owned');
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);
  const [shareDoc, setShareDoc] = useState<OwnedDocument | null>(null);
  const [viewDocId, setViewDocId] = useState<string | null>(null);
  const [auditDocId, setAuditDocId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [permFilter, setPermFilter] = useState<'all' | 'view' | 'download'>('all');

  const notify = (msg: string, error = false) => {
    setToast({ msg, error });
    setTimeout(() => setToast(null), 3000);
  };

  const loadDocuments = async () => {
    const data = await api<{ owned: OwnedDocument[]; shared: SharedDocument[] }>('/api/documents');
    setOwned(data.owned);
    setShared(data.shared);
  };

  useEffect(() => {
    api<{ user: User }>('/api/auth/me')
      .then((d) => {
        setUser(d.user);
        return loadDocuments();
      })
      .catch(() => {})
      .finally(() => setBooting(false));
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    if (title.trim()) form.append('title', title.trim());

    try {
      await api('/api/documents', { method: 'POST', body: form });
      setTitle('');
      setFile(null);
      (document.getElementById('file-input') as HTMLInputElement | null)?.value &&
        ((document.getElementById('file-input') as HTMLInputElement).value = '');
      notify('Document uploaded privately');
      await loadDocuments();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed', true);
    }
  };

  const handleDelete = async (doc: OwnedDocument) => {
    try {
      await api(`/api/documents/${doc.id}`, { method: 'DELETE' });
      notify('Document deleted');
      await loadDocuments();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', true);
    }
  };

  const handleLogout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setOwned([]);
    setShared([]);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Loading TrustVault...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        onAuthenticated={(u) => {
          setUser(u);
          loadDocuments().catch(() => {});
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-white">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <span className="font-bold text-white tracking-tight">TrustVault</span>
        </div>

        <nav className="flex items-center gap-1">
          {(
            [
              ['owned', 'My Documents'],
              ['shared', 'Shared With Me'],
              ['audit', 'Audit Trail'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                if (key !== 'audit') loadDocuments().catch(() => {});
              }}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                tab === key
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <div className="text-right text-xs">
            <div className="font-semibold text-white">{user.name}</div>
            <div className="text-slate-400">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log Out
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {tab === 'owned' && (
          <>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-1">
                <Lock className="w-4 h-4 text-cyan-400" />
                <h2 className="text-base font-semibold text-white">Upload Confidential Document</h2>
              </div>
              <p className="text-xs text-slate-400 mb-4">
                Private by default — unreachable by anyone else until you explicitly share it.
              </p>

              <form onSubmit={handleUpload} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Document title (optional)"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
                />
                <input
                  id="file-input"
                  type="file"
                  required
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-sm text-slate-300"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Upload
                </button>
              </form>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-white">Owned Documents</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300">
                    {owned.length}
                  </span>
                </div>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search documents..."
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white w-56"
                />
              </div>

              {owned.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  No documents uploaded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                        <th className="py-2.5 px-2">Title</th>
                        <th className="py-2.5 px-2">Size</th>
                        <th className="py-2.5 px-2">Access</th>
                        <th className="py-2.5 px-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {owned
                        .filter(
                          (d) =>
                            !searchQuery.trim() ||
                            d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            d.filename.toLowerCase().includes(searchQuery.toLowerCase())
                        )
                        .map((doc) => (
                        <tr key={doc.id}>
                          <td className="py-3 px-2">
                            <div className="font-medium text-white">{doc.title}</div>
                            <div className="text-xs text-slate-400">{doc.filename}</div>
                          </td>
                          <td className="py-3 px-2 text-xs text-slate-300">
                            {formatBytes(doc.size_bytes)}
                          </td>
                          <td className="py-3 px-2">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300">
                              {doc.share_count === 0 ? 'Private' : `${doc.share_count} shared`}
                            </span>
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewDocId(doc.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" /> View
                              </button>
                              <a
                                href={`/api/documents/${doc.id}/download`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200"
                              >
                                <Download className="w-3.5 h-3.5" /> Download
                              </a>
                              <button
                                type="button"
                                onClick={() => setShareDoc(doc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5" /> Share
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAuditDocId(doc.id);
                                  setTab('audit');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              >
                                <FileClock className="w-3.5 h-3.5" /> Audit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(doc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-red-500/15 hover:bg-red-500/25 text-red-300 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'shared' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-white">Shared With Me</h2>
                <p className="text-xs text-slate-400">
                  Permissions are enforced server-side on every request.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={permFilter}
                  onChange={(e) => setPermFilter(e.target.value as 'all' | 'view' | 'download')}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="all">All Permissions</option>
                  <option value="view">View Only</option>
                  <option value="download">Can Download</option>
                </select>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300">
                  {shared.length}
                </span>
              </div>
            </div>

            {shared.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">
                No documents have been shared with you.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                      <th className="py-2.5 px-2">Title</th>
                      <th className="py-2.5 px-2">Owner</th>
                      <th className="py-2.5 px-2">Permission</th>
                      <th className="py-2.5 px-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {shared
                      .filter((d) => permFilter === 'all' || d.permission === permFilter)
                      .map((doc) => (
                      <tr key={doc.id}>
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
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewDocId(doc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>
                            {doc.permission === 'download' ? (
                              <a
                                href={`/api/documents/${doc.id}/download`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200"
                              >
                                <Download className="w-3.5 h-3.5" /> Download
                              </a>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800/50 text-slate-500 cursor-not-allowed"
                              >
                                <Download className="w-3.5 h-3.5" /> Download
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'audit' && <AuditPanel ownedDocs={owned} initialDocId={auditDocId} />}
      </main>

      {shareDoc && (
        <ShareModal
          doc={shareDoc}
          onClose={() => setShareDoc(null)}
          onUpdated={() => loadDocuments().catch(() => {})}
        />
      )}

      {viewDocId && <ViewerModal docId={viewDocId} onClose={() => setViewDocId(null)} />}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 px-4 py-2.5 rounded-lg text-sm font-medium shadow-xl border ${
            toast.error
              ? 'bg-red-950 border-red-700 text-red-200'
              : 'bg-slate-800 border-slate-700 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
