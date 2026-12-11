import { PoolClient } from "pg";
import { pool } from "../config/db";
import {
  defaultEmailProvider,
  EmailProvider,
  OtpPurpose,
  ProviderNotConfiguredError,
} from "../providers/notification.provider";
import {
  generateNumericOtp,
  getOtpConfig,
  hashOtp,
  verifyOtpHash,
} from "../utils/otp";

export class OtpError extends Error {
  public readonly statusCode: number;
  public readonly retryAfterSeconds?: number;

  constructor(message: string, statusCode = 400, retryAfterSeconds?: number) {
    super(message);
    this.name = "OtpError";
    this.statusCode = statusCode;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface NotificationProviders {
  emailProvider?: EmailProvider;
}

interface OtpRow {
  id: string;
  otp_hash: string;
  is_expired: boolean;
  attempts: number;
}

/**
 * Checks whether resend cooldown has elapsed using database server time.
 */
export const ensureResendCooldownElapsed = async (
  userId: string,
  purpose: OtpPurpose,
  client?: PoolClient
): Promise<void> => {
  const runner = client ?? pool;
  const { resendCooldownSeconds } = getOtpConfig();

  const recent = await runner.query<{ elapsed_seconds: number }>(
    `SELECT FLOOR(EXTRACT(EPOCH FROM (NOW() - last_sent_at)))::int AS elapsed_seconds
     FROM otp_verifications
     WHERE user_id = $1 AND purpose = $2
     ORDER BY last_sent_at DESC
     LIMIT 1`,
    [userId, purpose]
  );

  const elapsedSeconds = recent.rows[0]?.elapsed_seconds;
  if (elapsedSeconds === undefined || elapsedSeconds === null) return;

  if (elapsedSeconds < resendCooldownSeconds) {
    const retryAfter = Math.max(1, resendCooldownSeconds - elapsedSeconds);
    throw new OtpError(
      `Please wait ${retryAfter} seconds before requesting another verification code`,
      429,
      retryAfter
    );
  }
};

/**
 * Generates, hashes, stores, and delivers a fresh 6-digit email OTP.
 */
export const issueAndSendOtp = async (params: {
  userId: string;
  destination: string;
  purpose: OtpPurpose;
  userName?: string;
  client?: PoolClient;
  providers?: NotificationProviders;
}): Promise<{ expiresInMinutes: number; cooldownSeconds: number }> => {
  const emailProvider = params.providers?.emailProvider ?? defaultEmailProvider;

  if (!emailProvider.isConfigured()) {
    throw new ProviderNotConfiguredError(
      "Email OTP delivery is not configured. Set EMAIL_PROVIDER_API_KEY and EMAIL_FROM in server/.env."
    );
  }

  const { expiryMinutes, resendCooldownSeconds } = getOtpConfig();
  const otp = generateNumericOtp();
  const otpHash = hashOtp({
    userId: params.userId,
    purpose: params.purpose,
    destination: params.destination,
    otp,
  });

  const ownClient = !params.client;
  const db = params.client ?? (await pool.connect());
  let createdOtpId: string | null = null;

  try {
    if (ownClient) {
      await db.query("BEGIN");
    }

    await ensureResendCooldownElapsed(params.userId, params.purpose, db);

    await db.query(
      `UPDATE otp_verifications
       SET consumed_at = NOW()
       WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL`,
      [params.userId, params.purpose]
    );

    const inserted = await db.query<{ id: string }>(
      `INSERT INTO otp_verifications (
         user_id, channel, destination, purpose, otp_hash, expires_at, attempts, last_sent_at
       )
       VALUES ($1, 'email', $2, $3, $4, NOW() + ($5::int * INTERVAL '1 minute'), 0, NOW())
       RETURNING id`,
      [
        params.userId,
        params.destination,
        params.purpose,
        otpHash,
        expiryMinutes,
      ]
    );
    createdOtpId = inserted.rows[0].id;

    if (ownClient) {
      await db.query("COMMIT");
    }
  } catch (error) {
    if (ownClient) {
      await db.query("ROLLBACK").catch(() => undefined);
    }
    throw error;
  } finally {
    if (ownClient) {
      db.release();
    }
  }

  try {
    await emailProvider.sendOtpEmail({
      to: params.destination,
      otp,
      purpose: params.purpose,
      expiresInMinutes: expiryMinutes,
      name: params.userName,
    });
  } catch (deliveryError) {
    if (ownClient && createdOtpId) {
      await pool
        .query("DELETE FROM otp_verifications WHERE id = $1", [createdOtpId])
        .catch(() => undefined);
    }
    throw deliveryError;
  }

  return {
    expiresInMinutes: expiryMinutes,
    cooldownSeconds: resendCooldownSeconds,
  };
};

/**
 * Verifies a 6-digit OTP inside a caller-managed transaction.
 * Callers must COMMIT when `valid === false` so attempt counts and
 * expired/locked markers persist in PostgreSQL before throwing `error`.
 */
export const verifyAndConsumeOtp = async (params: {
  userId: string;
  destination: string;
  purpose: OtpPurpose;
  otp: string;
  client: PoolClient;
}): Promise<{ valid: true } | { valid: false; error: OtpError }> => {
  const { maxAttempts } = getOtpConfig();

  const found = await params.client.query<OtpRow>(
    `SELECT id, otp_hash, (expires_at <= NOW()) AS is_expired, attempts
     FROM otp_verifications
     WHERE user_id = $1
       AND destination = $2
       AND purpose = $3
       AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [params.userId, params.destination, params.purpose]
  );

  const row = found.rows[0];
  if (!row) {
    return {
      valid: false,
      error: new OtpError("Invalid or expired verification code", 400),
    };
  }

  if (row.is_expired) {
    await params.client.query(
      "UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1",
      [row.id]
    );
    return {
      valid: false,
      error: new OtpError("Invalid or expired verification code", 400),
    };
  }

  if (row.attempts >= maxAttempts) {
    await params.client.query(
      "UPDATE otp_verifications SET consumed_at = NOW() WHERE id = $1",
      [row.id]
    );
    return {
      valid: false,
      error: new OtpError(
        "Maximum verification attempts exceeded. Please request a new code.",
        429
      ),
    };
  }

  const isMatch = verifyOtpHash({
    userId: params.userId,
    purpose: params.purpose,
    destination: params.destination,
    otp: params.otp,
    storedHash: row.otp_hash,
  });

  if (!isMatch) {
    const updated = await params.client.query<{ attempts: number }>(
      `UPDATE otp_verifications
       SET
         attempts = attempts + 1,
         consumed_at = CASE WHEN attempts + 1 >= $2 THEN NOW() ELSE consumed_at END
       WHERE id = $1
       RETURNING attempts`,
      [row.id, maxAttempts]
    );

    const newAttempts = updated.rows[0]?.attempts ?? row.attempts + 1;
    if (newAttempts >= maxAttempts) {
      return {
        valid: false,
        error: new OtpError(
          "Maximum verification attempts exceeded. Please request a new code.",
          429
        ),
      };
    }

    return {
      valid: false,
      error: new OtpError("Invalid or expired verification code", 400),
    };
  }

  const consumed = await params.client.query<{ id: string }>(
    `UPDATE otp_verifications
     SET consumed_at = NOW()
     WHERE id = $1 AND consumed_at IS NULL
     RETURNING id`,
    [row.id]
  );

  if (consumed.rows.length === 0) {
    return {
      valid: false,
      error: new OtpError("Invalid or expired verification code", 400),
    };
  }

  return { valid: true };
};
