import mongoose, { Schema, Document as MongoDoc } from 'mongoose';

export interface IEmailOtp extends MongoDoc {
  email: string;
  name: string;
  password_hash: string;
  otp_hash: string;
  expires_at: Date;
  attempt_count: number;
  verified: boolean;
  invalidated: boolean;
  last_sent_at: Date;
  created_at: Date;
}

const EmailOtpSchema = new Schema<IEmailOtp>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    password_hash: { type: String, required: true },
    otp_hash: { type: String, required: true },
    expires_at: { type: Date, required: true, index: true },
    attempt_count: { type: Number, default: 0 },
    verified: { type: Boolean, default: false },
    invalidated: { type: Boolean, default: false },
    last_sent_at: { type: Date, required: true },
    created_at: { type: Date, default: Date.now },
  },
  { collection: 'email_otps' }
);

export const EmailOtpModel =
  (mongoose.models.EmailOtp as mongoose.Model<IEmailOtp>) ||
  mongoose.model<IEmailOtp>('EmailOtp', EmailOtpSchema);
