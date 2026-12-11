import crypto from "crypto";
import { OtpPurpose } from "../providers/notification.provider";

export interface OtpConfig {
  expiryMinutes: number;
  resendCooldownSeconds: number;
  maxAttempts: number;
}

const parsePositiveInt = (raw: string | undefined, fallback: number): number => {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const getOtpConfig = (): OtpConfig => ({
  expiryMinutes: parsePositiveInt(process.env.OTP_EXPIRY_MINUTES, 5),
  resendCooldownSeconds: parsePositiveInt(
    process.env.OTP_RESEND_COOLDOWN_SECONDS,
    60
  ),
  maxAttempts: parsePositiveInt(process.env.OTP_MAX_ATTEMPTS, 5),
});

const getOtpHmacSecret = (): string => {
  const secret = process.env.OTP_HMAC_SECRET || process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error("JWT_SECRET or OTP_HMAC_SECRET must be configured.");
  }
  return secret;
};

/**
 * Generates a cryptographically secure 6-digit numeric OTP.
 */
export const generateNumericOtp = (): string =>
  crypto.randomInt(100000, 1000000).toString();

/**
 * Hashes an OTP bound to its user, purpose, destination, and random salt.
 */
export const hashOtp = (params: {
  userId: string;
  purpose: OtpPurpose;
  destination: string;
  otp: string;
}): string => {
  const salt = crypto.randomBytes(16).toString("hex");
  const digest = crypto
    .createHmac("sha256", getOtpHmacSecret())
    .update(
      `${salt}:${params.userId}:${params.purpose}:${params.destination}:${params.otp}`
    )
    .digest("hex");
  return `${salt}:${digest}`;
};

/**
 * Verifies a plaintext OTP against a stored salted HMAC hash in constant time.
 */
export const verifyOtpHash = (params: {
  userId: string;
  purpose: OtpPurpose;
  destination: string;
  otp: string;
  storedHash: string;
}): boolean => {
  const parts = params.storedHash.split(":");
  if (parts.length !== 2) return false;

  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actualHex = crypto
    .createHmac("sha256", getOtpHmacSecret())
    .update(
      `${salt}:${params.userId}:${params.purpose}:${params.destination}:${params.otp}`
    )
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = Buffer.from(actualHex, "hex");
  if (expectedBuf.length === 0 || expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
};

