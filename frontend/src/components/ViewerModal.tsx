import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { api } from '../api/client';

interface ViewerModalProps {
  docId: string;
  onClose: () => void;
}

interface DocDetails {
  document: {
    id: string;
    title: string;
    filename: string;
    mime_type: string;
    size_bytes: number;
  };
  access: {
    role: 'owner' | 'recipient';
    permission: 'view' | 'download';
  };
}

export const ViewerModal: React.FC<ViewerModalProps> = ({ docId, onClose }) => {
  const [details, setDetails] = useState<DocDetails | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const meta = await api<DocDetails>(`/api/documents/${docId}`);
        if (!active) return;
        setDetails(meta);

        const mime = meta.document.mime_type;
        if (mime.startsWith('text/') || mime === 'application/json') {
          const res = await fetch(`/api/documents/${docId}/view`, { credentials: 'include' });
          if (!res.ok) throw new Error('Access denied');
          const txt = await res.text();
          if (active) setTextContent(txt);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to open document');
      }
    })();
    return () => {
      active = false;
    };
  }, [docId]);

  const viewUrl = `/api/documents/${docId}/view`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-2xl flex flex-col gap-4 max-h-[90vh]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-white">
              {details?.document.title || 'Document Preview'}
            </h3>
            {details && (
              <p className="text-xs text-slate-400">
                {details.document.filename} &bull;{' '}
                {details.access.permission === 'download'
                  ? 'Download permitted'
                  : 'View Only (download blocked on server)'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {details?.access.permission === 'download' && (
              <a
                href={`/api/documents/${docId}/download`}
                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 overflow-auto min-h-[340px] max-h-[68vh]">
          {error && (
            <div className="text-red-300 text-sm p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
              {error}
            </div>
          )}
          {!error && !details && <p className="text-sm text-slate-400">Loading document...</p>}
          {!error && details && (
            <>
              {details.document.mime_type.startsWith('image/') ? (
                <img src={viewUrl} alt={details.document.title} className="max-w-full mx-auto rounded" />
              ) : details.document.mime_type === 'application/pdf' ? (
                <iframe src={`${viewUrl}#toolbar=0`} className="w-full h-[60vh] bg-white rounded" />
              ) : textContent !== null ? (
                <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap break-words">
                  {textContent}
                </pre>
              ) : (
                <p className="text-sm text-slate-400 text-center py-12">
                  Inline preview is not supported for {details.document.mime_type}.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
