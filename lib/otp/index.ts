import { createHash, randomInt } from "node:crypto";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rateLimit";

export interface OtpProvider {
  send(phone: string, code: string): Promise<void>;
}

/** Logs codes instead of sending SMS. Swap for an SMS gateway (e.g. Tunisie Telecom, Twilio) behind this interface. */
export class MockOtpProvider implements OtpProvider {
  async send(phone: string, code: string) {
    console.info(`[otp] code for ${phone}: ${code}`);
  }
}

let provider: OtpProvider = new MockOtpProvider();
export const setOtpProvider = (p: OtpProvider) => (provider = p);

const hash = (code: string) => createHash("sha256").update(code).digest("hex");

/** Normalises Tunisian numbers to +216XXXXXXXX. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[\s.-]/g, "");
  const m = digits.match(/^(?:\+216|00216|216)?([2-9]\d{7})$/);
  return m ? `+216${m[1]}` : null;
}

export async function requestPhoneOtp(user: User, rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new DomainError("PHONE_INVALID");
  await enforceRateLimit(`otp:send:${user.id}`, 3, 15 * 60);
  const code = process.env.OTP_MOCK_FIXED === "true" ? "000000" : String(randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.phoneOtp.deleteMany({ where: { userId: user.id } });
  await prisma.phoneOtp.create({ data: { userId: user.id, phone, codeHash: hash(code), expiresAt: new Date(Date.now() + 10 * 60_000) } });
  await provider.send(phone, code);
  return phone;
}

export async function verifyPhoneOtp(user: User, code: string) {
  const otp = await prisma.phoneOtp.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  if (!otp || otp.expiresAt < new Date()) throw new DomainError("OTP_EXPIRED");
  if (otp.attempts >= 5) throw new DomainError("OTP_TOO_MANY");
  if (hash(code.trim()) !== otp.codeHash) {
    await prisma.phoneOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw new DomainError("OTP_WRONG");
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { phone: otp.phone, phoneVerifiedAt: new Date() } }),
    prisma.phoneOtp.deleteMany({ where: { userId: user.id } }),
  ]);
}
