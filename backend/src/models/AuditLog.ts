import mongoose, { Schema, Document as MongoDoc } from 'mongoose';

export type AuditActionType =
  | 'register'
  | 'EMAIL_VERIFIED'
  | 'login'
  | 'LOGIN_FAILED'
  | 'logout'
  | 'upload'
  | 'share'
  | 'PERMISSION_UPDATED'
  | 'revoke'
  | 'view'
  | 'download'
  | 'ACCESS_DENIED'
  | 'delete'
  | 'DOCUMENT_EXPIRY_SET'
  | 'DOCUMENT_EXPIRY_UPDATED'
  | 'DOCUMENT_EXPIRED'
  | 'DOCUMENT_EXPIRY_EXTENSION'
  | 'HISTORY_EXPORTED';

export interface IAuditLog extends MongoDoc {
  seq: number;
  actor_id: string | null;
  actor_email: string | null;
  action: AuditActionType;
  result: 'SUCCESS' | 'DENIED';
  correlation_id: string | null;
  document_id: string | null;
  document_title: string | null;
  target_user_id: string | null;
  target_user_email: string | null;
  details: string | null;
  timestamp: Date;
  previous_hash: string;
  entry_hash: string;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    seq: { type: Number, required: true, unique: true },
    actor_id: { type: String, default: null, index: true },
    actor_email: { type: String, default: null },
    action: {
      type: String,
      enum: [
        'register',
        'EMAIL_VERIFIED',
        'login',
        'LOGIN_FAILED',
        'logout',
        'upload',
        'share',
        'PERMISSION_UPDATED',
        'revoke',
        'view',
        'download',
        'ACCESS_DENIED',
        'delete',
        'DOCUMENT_EXPIRY_SET',
        'DOCUMENT_EXPIRY_UPDATED',
        'DOCUMENT_EXPIRED',
        'DOCUMENT_EXPIRY_EXTENSION',
        'HISTORY_EXPORTED',
      ],
      required: true,
    },
    result: { type: String, enum: ['SUCCESS', 'DENIED'], default: 'SUCCESS' },
    correlation_id: { type: String, default: null },
    document_id: { type: String, default: null, index: true },
    document_title: { type: String, default: null },
    target_user_id: { type: String, default: null },
    target_user_email: { type: String, default: null },
    details: { type: String, default: null },
    timestamp: { type: Date, default: Date.now, index: true },
    previous_hash: { type: String, required: true },
    entry_hash: { type: String, required: true },
  },
  { collection: 'audit_logs' }
);

function rejectMutation() {
  throw new Error('audit_logs is append-only and cannot be modified or deleted');
}

AuditLogSchema.pre('updateOne', rejectMutation);
AuditLogSchema.pre('updateMany', rejectMutation);
AuditLogSchema.pre('findOneAndUpdate', rejectMutation);
AuditLogSchema.pre('replaceOne', rejectMutation);
AuditLogSchema.pre('deleteOne', { document: false, query: true }, rejectMutation);
AuditLogSchema.pre('deleteMany', rejectMutation);
AuditLogSchema.pre('findOneAndDelete', rejectMutation);

export const AuditLogModel =
  (mongoose.models.AuditLog as mongoose.Model<IAuditLog>) ||
  mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
