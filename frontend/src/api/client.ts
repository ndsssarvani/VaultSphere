export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface OwnedDocument {
  id: string;
  title: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  expires_at: string | null;
  expiry_status: 'ACTIVE' | 'EXPIRED';
  expired_at: string | null;
  created_at: string;
  share_count: number;
}

export interface SharedDocument {
  id: string;
  title: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  expires_at: string | null;
  expiry_status: 'ACTIVE' | 'EXPIRED';
  expired_at: string | null;
  created_at: string;
  permission: 'view' | 'download';
  shared_at: string;
  owner_name: string;
  owner_email: string;
}

export interface ShareGrant {
  id: string;
  user_id: string;
  name: string;
  email: string;
  permission: 'view' | 'download';
  created_at: string;
  updated_at: string;
}

export interface AuditLogEntry {
  seq: number;
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  result?: 'SUCCESS' | 'DENIED';
  correlation_id?: string | null;
  document_id: string | null;
  document_title: string | null;
  target_user_id: string | null;
  target_user_email: string | null;
  details: string | null;
  timestamp: string;
  previous_hash: string;
  entry_hash: string;
}

export interface AuditIntegrity {
  valid: boolean;
  totalEntries: number;
  brokenAtSeq: number | null;
}

export async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}
