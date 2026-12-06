import nodemailer from 'nodemailer';
import { AppConfig } from '../config';

export interface OtpEmailPayload {
  to: string;
  name: string;
  otp: string;
}

export interface EmailSender {
  sendVerificationOtp(payload: OtpEmailPayload): Promise<void>;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildVerificationEmailHtml(name: string, otp: string): string {
  const safeName = escapeHtml(name);
  const safeOtp = escapeHtml(otp);

  return `
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#050c11;font-family:Arial,Helvetica,sans-serif;color:#e8dfd4;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="520" cellspacing="0" cellpadding="0" style="max-width:520px;background:#091218;border:1px solid #2b3b42;padding:32px;">
          <tr>
            <td style="font-family:'Courier New',monospace;font-size:13px;letter-spacing:4px;color:#9cd9dc;text-transform:uppercase;padding-bottom:16px;">
              TRUSTVAULT // IDENTITY VERIFICATION
            </td>
          </tr>
          <tr>
            <td style="font-size:20px;font-weight:600;color:#e8dfd4;padding-bottom:12px;">
              Verify your email address
            </td>
          </tr>
          <tr>
            <td style="font-size:14px;line-height:1.6;color:#95a3a7;padding-bottom:24px;">
              Hello ${safeName},<br/><br/>
              Use the 6-digit verification code below to complete your TrustVault account registration:
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:16px 0 24px;">
              <div style="display:inline-block;background:#051016;border:1px solid #9cd9dc;padding:14px 28px;font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#e8dfd4;">
                ${safeOtp}
              </div>
            </td>
          </tr>
          <tr>
            <td style="font-size:13px;line-height:1.6;color:#95a3a7;border-top:1px solid #1f2e35;padding-top:18px;">
              <strong style="color:#e8dfd4;">This code expires in 5 minutes.</strong><br/>
              For your security, do not share this code with anyone. TrustVault staff will never ask for your verification code.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

export function createSmtpEmailSender(config: AppConfig): EmailSender {
  return {
    async sendVerificationOtp({ to, name, otp }: OtpEmailPayload): Promise<void> {
      const { smtp } = config;
      if (!smtp || !smtp.host || !smtp.user || !smtp.password || !smtp.from) {
        throw new Error(
          'Email delivery is not configured (missing SMTP_HOST, SMTP_USER, SMTP_PASSWORD, or EMAIL_FROM).'
        );
      }

      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: {
          user: smtp.user,
          pass: smtp.password,
        },
      });

      await transporter.sendMail({
        from: smtp.from,
        to,
        subject: 'TrustVault — Your 6-Digit Verification Code',
        text: `Hello ${name},\n\nYour TrustVault verification code is: ${otp}\n\nThis code expires in 5 minutes. Do not share this code with anyone.`,
        html: buildVerificationEmailHtml(name, otp),
      });
    },
  };
}
