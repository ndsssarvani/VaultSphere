import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, OwnedDocument } from '../api/client';
import { AuditPanel } from '../components/AuditPanel';

export const AuditLogsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const initialDocId = searchParams.get('documentId') || '';

  useEffect(() => {
    api<{ owned: OwnedDocument[] }>('/api/documents')
      .then((d) => setOwned(d.owned))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Audit Logs</h1>
        <p className="text-sm text-slate-400">
          Append-only, SHA-256 hash-chained security events for your documents.
        </p>
      </div>
      <AuditPanel ownedDocs={owned} initialDocId={initialDocId} />
    </div>
  );
};
