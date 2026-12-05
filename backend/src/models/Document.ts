import mongoose, { Schema, Document as MongoDoc, Types } from 'mongoose';

export interface IDocument extends MongoDoc {
  owner_id: Types.ObjectId;
  title: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  checksum: string;
  storage_key: string;
  expires_at: Date | null;
  expiry_status: 'ACTIVE' | 'EXPIRED';
  expired_at: Date | null;
  expiry_notification_sent: boolean;
  created_at: Date;
  updated_at: Date;
}

const DocumentSchema = new Schema<IDocument>(
  {
    owner_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    filename: { type: String, required: true },
    mime_type: { type: String, required: true },
    size_bytes: { type: Number, required: true },
    checksum: { type: String, required: true },
    storage_key: { type: String, required: true, unique: true },
    expires_at: { type: Date, default: null, index: true },
    expiry_status: { type: String, enum: ['ACTIVE', 'EXPIRED'], default: 'ACTIVE', index: true },
    expired_at: { type: Date, default: null },
    expiry_notification_sent: { type: Boolean, default: false },
  },
  {
    collection: 'documents',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

export const DocumentModel =
  (mongoose.models.Document as mongoose.Model<IDocument>) ||
  mongoose.model<IDocument>('Document', DocumentSchema);
