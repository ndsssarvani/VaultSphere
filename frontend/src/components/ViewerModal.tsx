import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X, Clock } from 'lucide-react';
import { api } from '../api/client';
import { ExpiryBadge } from './ExpiryBadge';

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
    expires_at: string | null;
    expiry_status: 'ACTIVE' | 'EXPIRED';
    expired_at: string | null;
  };
  access: {
    role: 'owner' | 'recipient';
    permission: 'view' | 'download' | 'none';
    expired?: boolean;
  };
}

export const ViewerModal: React.FC<ViewerModalProps> = ({ docId, onClose }) => {
  const [details, setDetails] = useState<DocDetails | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [expiredInfo, setExpiredInfo] = useState<{ title?: string; expiredAt?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdBlobUrl: string | null = null;
    (async () => {
      try {
        const res = await fetch(`/api/documents/${docId}`, { credentials: 'include' });
        const data = await res.json().catch(() => null);

        if (res.status === 410 || data?.access?.expired || data?.document?.expiry_status === 'EXPIRED') {
          if (active) {
            setExpiredInfo({
              title: data?.title || data?.document?.title,
              expiredAt: data?.expiredAt || data?.document?.expired_at || data?.document?.expires_at,
            });
          }
          return;
        }

        if (!res.ok) {
          throw new Error(data?.error || 'Unable to open document');
        }

        if (!active) return;
        setDetails(data as DocDetails);

        const mime = data.document.mime_type;
        if (mime.startsWith('text/') || mime === 'application/json') {
          const viewRes = await fetch(`/api/documents/${docId}/view`, { credentials: 'include' });
          if (viewRes.status === 410) {
            const errJson = await viewRes.json().catch(() => null);
            if (active) setExpiredInfo({ title: errJson?.title, expiredAt: errJson?.expiredAt });
            return;
          }
          if (!viewRes.ok) {
            const errJson = await viewRes.json().catch(() => null);
            throw new Error(errJson?.error || 'Unable to load document');
          }
          const txt = await viewRes.text();
          if (active) setTextContent(txt);
        } else if (mime.startsWith('image/') || mime === 'application/pdf') {
          const viewRes = await fetch(`/api/documents/${docId}/view`, { credentials: 'include' });
          if (viewRes.status === 410) {
            const errJson = await viewRes.json().catch(() => null);
            if (active) setExpiredInfo({ title: errJson?.title, expiredAt: errJson?.expiredAt });
            return;
          }
          if (!viewRes.ok) {
            const errJson = await viewRes.json().catch(() => null);
            throw new Error(
              errJson?.error === 'Stored file not found'
                ? 'Stored file not found in this server’s storage (if uploaded on another host without shared S3, please re-upload it here).'
                : errJson?.error || 'Unable to load document'
            );
          }
          const blob = await viewRes.blob();
          createdBlobUrl = URL.createObjectURL(blob);
          if (active) setBlobUrl(createdBlobUrl);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to open document');
      }
    })();
    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [docId]);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 shadow-2xl flex flex-col gap-3 h-[88vh] max-h-[88vh] overflow-hidden">
        <div className="shrink-0 flex items-start justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-white">
                {expiredInfo?.title || details?.document.title || 'Document Preview'}
              </h3>
              {details && (
                <ExpiryBadge
                  expiresAt={details.document.expires_at}
                  expiryStatus={details.document.expiry_status}
                />
              )}
            </div>
            {details && !expiredInfo && (
              <p className="text-xs text-slate-400 mt-0.5">
                {details.document.filename} &bull;{' '}
                {details.access.permission === 'download'
                  ? 'Download permitted'
                  : 'View Only (download blocked on server)'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!expiredInfo && details?.access.permission === 'download' && (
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
              aria-label="Close document viewer"
              title="Close"
              className="text-slate-300 hover:text-white p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-slate-950 border border-slate-800 rounded-lg p-3 sm:p-4 overflow-auto">
          {expiredInfo ? (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4 space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center text-slate-400">
                <Clock className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-white">Document Expired</h4>
              <p className="text-sm text-slate-400 max-w-md">
                This document is no longer available because its configured availability period has
                ended.
              </p>
              <div className="text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-lg px-4 py-2.5 space-y-1">
                {expiredInfo.title && (
                  <div>
                    Document: <strong className="text-slate-200">{expiredInfo.title}</strong>
                  </div>
                )}
                {expiredInfo.expiredAt && (
                  <div>
                    Expired On:{' '}
                    <strong className="text-slate-200">
                      {new Date(expiredInfo.expiredAt).toLocaleString()}
                    </strong>
                  </div>
                )}
                <div>
                  Status: <span className="font-semibold text-slate-300">EXPIRED</span>
                </div>
              </div>
            </div>
          ) : error ? (
            <div className="text-red-300 text-sm p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
              {error}
            </div>
          ) : !details ? (
            <p className="text-sm text-slate-400">Loading document...</p>
          ) : details.document.mime_type.startsWith('image/') ? (
            blobUrl ? (
              <img src={blobUrl} alt={details.document.title} className="max-w-full mx-auto rounded" />
            ) : (
              <p className="text-sm text-slate-400">Loading document preview...</p>
            )
          ) : details.document.mime_type === 'application/pdf' ? (
            blobUrl ? (
              <iframe src={`${blobUrl}#toolbar=0`} className="w-full h-full min-h-[55vh] bg-white rounded" />
            ) : (
              <p className="text-sm text-slate-400">Loading document preview...</p>
            )
          ) : textContent !== null ? (
            <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap break-words">
              {textContent}
            </pre>
          ) : (
            <p className="text-sm text-slate-400 text-center py-12">
              Inline preview is not supported for {details.document.mime_type}.
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
