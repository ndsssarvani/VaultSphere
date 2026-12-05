import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, Lock, Eye, Download, Share2, FileClock, Trash2 } from 'lucide-react';
import { api, OwnedDocument } from '../api/client';
import { ShareModal } from '../components/ShareModal';
import { ViewerModal } from '../components/ViewerModal';

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const MyDocumentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'private' | 'shared'>('all');
  const [shareDoc, setShareDoc] = useState<OwnedDocument | null>(null);
  const [viewDocId, setViewDocId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);

  const notify = (msg: string, error = false) => {
    setToast({ msg, error });
    setTimeout(() => setToast(null), 3200);
  };

  const loadOwned = async () => {
    const data = await api<{ owned: OwnedDocument[] }>('/api/documents');
    setOwned(data.owned);
  };

  useEffect(() => {
    loadOwned().catch(() => {});
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    if (title.trim()) form.append('title', title.trim());

    try {
      await api('/api/documents', { method: 'POST', body: form });
      setTitle('');
      setFile(null);
      const input = document.getElementById('my-docs-file-input') as HTMLInputElement | null;
      if (input) input.value = '';
      notify('Document uploaded privately');
      await loadOwned();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed', true);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: OwnedDocument) => {
    try {
      await api(`/api/documents/${doc.id}`, { method: 'DELETE' });
      notify('Document deleted');
      await loadOwned();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', true);
    }
  };

  const filtered = owned.filter((d) => {
    const matchesSearch =
      !searchQuery.trim() ||
      d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.filename.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'private' && d.share_count === 0) ||
      (statusFilter === 'shared' && d.share_count > 0);
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">My Documents</h1>
        <p className="text-sm text-slate-400">
          Files you own. Private by default until explicitly shared with a registered user.
        </p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-1">
          <Lock className="w-4 h-4 text-cyan-400" />
          <h2 className="text-base font-semibold text-white">Upload Confidential Document</h2>
        </div>
        <p className="text-xs text-slate-400 mb-4">
          Supported: PDF, PNG, JPEG, WEBP, DOCX, TXT, MD, CSV, JSON (max 25 MB).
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
            id="my-docs-file-input"
            type="file"
            required
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-sm text-slate-300"
          />
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Uploading...' : 'Upload'}
          </button>
        </form>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-white">Owned Files</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300">
              {filtered.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or filename..."
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white w-56"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'private' | 'shared')}
              className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              <option value="private">Private Only</option>
              <option value="shared">Shared</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">No matching documents found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-2.5 px-2">Document</th>
                  <th className="py-2.5 px-2">Size</th>
                  <th className="py-2.5 px-2">Uploaded</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((doc) => (
                  <tr key={doc.id}>
                    <td className="py-3 px-2">
                      <div className="font-medium text-white">{doc.title}</div>
                      <div className="text-xs text-slate-400">{doc.filename}</div>
                    </td>
                    <td className="py-3 px-2 text-xs text-slate-300">
                      {formatBytes(doc.size_bytes)}
                    </td>
                    <td className="py-3 px-2 text-xs text-slate-400 whitespace-nowrap">
                      {new Date(doc.created_at).toLocaleString()}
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
                          onClick={() => navigate(`/audit?documentId=${doc.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        >
                          <FileClock className="w-3.5 h-3.5" /> Audit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(doc)}
                          aria-label={`Delete ${doc.title}`}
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

      {shareDoc && (
        <ShareModal
          doc={shareDoc}
          onClose={() => setShareDoc(null)}
          onUpdated={() => loadOwned().catch(() => {})}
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
};
