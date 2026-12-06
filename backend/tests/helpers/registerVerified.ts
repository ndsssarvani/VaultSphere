import request from 'supertest';

export function createTestEmailSpy() {
  const sent = new Map<string, string[]>();

  return {
    sent,
    emailSender: {
      async sendVerificationOtp({ to, otp }: { to: string; name: string; otp: string }) {
        const key = to.toLowerCase();
        const list = sent.get(key) || [];
        list.push(otp);
        sent.set(key, list);
      },
    },
    getLatestOtp(email: string): string {
      const list = sent.get(email.toLowerCase()) || [];
      const otp = list[list.length - 1];
      if (!otp) throw new Error(`No OTP captured for ${email}`);
      return otp;
    },
  };
}

export async function registerAndVerify(
  agent: ReturnType<typeof request.agent>,
  spy: ReturnType<typeof createTestEmailSpy>,
  input: { name: string; email: string; password: string }
) {
  await agent.post('/api/auth/register').send(input).expect(202);
  const otp = spy.getLatestOtp(input.email);
  return agent.post('/api/auth/verify-otp').send({ email: input.email, otp }).expect(201);
}
