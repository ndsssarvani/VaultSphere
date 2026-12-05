import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, Lock, Eye, Download, Share2, FileClock, Trash2, Clock } from 'lucide-react';
import { api, OwnedDocument } from '../api/client';
import { ShareModal } from '../components/ShareModal';
import { ViewerModal } from '../components/ViewerModal';
import { ExpiryBadge } from '../components/ExpiryBadge';
import { ExtendExpiryModal } from '../components/ExtendExpiryModal';

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const EXPIRY_OPTIONS = [
  { value: '24h', label: '24 Hours', ms: 24 * 3600 * 1000 },
  { value: '1h', label: '1 Hour', ms: 1 * 3600 * 1000 },
  { value: '6h', label: '6 Hours', ms: 6 * 3600 * 1000 },
  { value: '12h', label: '12 Hours', ms: 12 * 3600 * 1000 },
  { value: '3d', label: '3 Days', ms: 3 * 24 * 3600 * 1000 },
  { value: '7d', label: '7 Days', ms: 7 * 24 * 3600 * 1000 },
  { value: '15d', label: '15 Days', ms: 15 * 24 * 3600 * 1000 },
  { value: '30d', label: '30 Days', ms: 30 * 24 * 3600 * 1000 },
  { value: 'custom', label: 'Custom Date and Time', ms: 0 },
  { value: 'none', label: 'No Expiry', ms: 0 },
];

export const MyDocumentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [expiryPreset, setExpiryPreset] = useState('24h');
  const [customDate, setCustomDate] = useState('');
  const [customTime, setCustomTime] = useState('18:00');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'private' | 'shared' | 'expired'>('all');
  const [shareDoc, setShareDoc] = useState<OwnedDocument | null>(null);
  const [extendDoc, setExtendDoc] = useState<OwnedDocument | null>(null);
  const [viewDocId, setViewDocId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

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

  const computePreviewExpiry = (): string | null => {
    if (expiryPreset === 'none') return null;
    if (expiryPreset === 'custom') {
      if (!customDate || !customTime) return null;
      const d = new Date(`${customDate}T${customTime}`);
      return Number.isNaN(d.getTime()) ? null : d.toLocaleString();
    }
    const opt = EXPIRY_OPTIONS.find((o) => o.value === expiryPreset);
    if (!opt || !opt.ms) return null;
    return new Date(Date.now() + opt.ms).toLocaleString();
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    const form = new FormData();
    form.append('file', file);
    if (title.trim()) form.append('title', title.trim());
    form.append('expiryPreset', expiryPreset);

    if (expiryPreset === 'custom') {
      if (!customDate || !customTime) {
        notify('Please select a custom expiry date and time', true);
        return;
      }
      const dt = new Date(`${customDate}T${customTime}`);
      if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
        notify('Custom expiry date and time must be in the future', true);
        return;
      }
      form.append('expiresAt', dt.toISOString());
    }

    setUploading(true);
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
      (statusFilter === 'private' && d.share_count === 0 && d.expiry_status === 'ACTIVE') ||
      (statusFilter === 'shared' && d.share_count > 0 && d.expiry_status === 'ACTIVE') ||
      (statusFilter === 'expired' && d.expiry_status === 'EXPIRED');
    return matchesSearch && matchesStatus;
  });

  const previewExpiry = computePreviewExpiry();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">My Documents</h1>
        <p className="text-sm text-slate-400">
          Files you own. Private by default until explicitly shared with a registered user.
        </p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Lock className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">Upload Confidential Document</h2>
          </div>
          <p className="text-xs text-slate-400">
            Supported: PDF, PNG, JPEG, WEBP, DOCX, TXT, MD, CSV, JSON (max 25 MB).
          </p>
        </div>

        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                Document Availability / Set Expiry
              </span>
              <span className="text-xs text-slate-500">Timezone: {tz} (stored in UTC)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Availability Duration</label>
                <select
                  value={expiryPreset}
                  onChange={(e) => setExpiryPreset(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {EXPIRY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              {expiryPreset === 'custom' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Expiry Date</label>
                    <input
                      type="date"
                      required
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Expiry Time</label>
                    <input
                      type="time"
                      required
                      value={customTime}
                      onChange={(e) => setCustomTime(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="text-xs text-slate-400">
              {expiryPreset === 'none' ? (
                <span>Availability: <strong className="text-slate-200">No Expiry</strong></span>
              ) : previewExpiry ? (
                <span>
                  Expires On: <strong className="text-cyan-300">{previewExpiry}</strong>
                </span>
              ) : (
                <span>Select a future expiry date and time.</span>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-lg cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Uploading...' : 'Upload Private Document'}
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
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'private' | 'shared' | 'expired')
              }
              className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              <option value="private">Private Only</option>
              <option value="shared">Shared</option>
              <option value="expired">Expired</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">No matching documents found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-2.5 px-2">Document</th>
                  <th className="py-2.5 px-2">Size</th>
                  <th className="py-2.5 px-2">Availability</th>
                  <th className="py-2.5 px-2">Sharing</th>
                  <th className="py-2.5 px-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((doc) => {
                  const expired = doc.expiry_status === 'EXPIRED';
                  return (
                    <tr key={doc.id} className={expired ? 'opacity-75' : ''}>
                      <td className="py-3 px-2">
                        <div className="font-medium text-white">{doc.title}</div>
                        <div className="text-xs text-slate-400">{doc.filename}</div>
                      </td>
                      <td className="py-3 px-2 text-xs text-slate-300">
                        {formatBytes(doc.size_bytes)}
                      </td>
                      <td className="py-3 px-2">
                        <ExpiryBadge expiresAt={doc.expires_at} expiryStatus={doc.expiry_status} />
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
                          {!expired && (
                            <>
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
                                onClick={() => setExtendDoc(doc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-300 cursor-pointer"
                              >
                                <Clock className="w-3.5 h-3.5" /> Extend
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => navigate(`/documents/${doc.id}/history`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                          >
                            <FileClock className="w-3.5 h-3.5" /> History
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
                  );
                })}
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

      {extendDoc && (
        <ExtendExpiryModal
          doc={extendDoc}
          onClose={() => setExtendDoc(null)}
          onExtended={() => {
            notify('Document expiry extended');
            loadOwned().catch(() => {});
          }}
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
