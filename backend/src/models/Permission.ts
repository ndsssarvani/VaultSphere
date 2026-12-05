import mongoose, { Schema, Document as MongoDoc, Types } from 'mongoose';

export interface IPermission extends MongoDoc {
  document_id: Types.ObjectId;
  user_id: Types.ObjectId;
  permission: 'view' | 'download';
  granted_by: Types.ObjectId;
  revoked_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const PermissionSchema = new Schema<IPermission>(
  {
    document_id: { type: Schema.Types.ObjectId, ref: 'Document', required: true, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    permission: { type: String, enum: ['view', 'download'], required: true },
    granted_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    revoked_at: { type: Date, default: null },
  },
  {
    collection: 'permissions',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

PermissionSchema.index({ document_id: 1, user_id: 1 }, { unique: true });

export const PermissionModel =
  (mongoose.models.Permission as mongoose.Model<IPermission>) ||
  mongoose.model<IPermission>('Permission', PermissionSchema);
