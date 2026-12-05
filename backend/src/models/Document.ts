import mongoose, { Schema, Document as MongoDoc, Types } from 'mongoose';

export interface IDocument extends MongoDoc {
  owner_id: Types.ObjectId;
  title: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  checksum: string;
  storage_key: string;
  created_at: Date;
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
    created_at: { type: Date, default: Date.now },
  },
  { collection: 'documents' }
);

export const DocumentModel =
  (mongoose.models.Document as mongoose.Model<IDocument>) ||
  mongoose.model<IDocument>('Document', DocumentSchema);
