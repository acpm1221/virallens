import { pool, query } from "../config/db";
import {
  defaultGoogleProvider,
  GoogleOAuthProvider,
} from "../providers/google.provider";
import {
  defaultEmailProvider,
  ProviderNotConfiguredError,
} from "../providers/notification.provider";
import {
  GoogleExchangeInput,
  PasswordLoginInput,
  PublicUser,
  RequestLoginOtpInput,
  ResendSignupOtpInput,
  SignupInput,
  UserRow,
  VerifyLoginOtpInput,
  VerifySignupOtpInput,
} from "../types/auth.types";
import { signToken } from "../utils/jwt";
import { comparePassword, hashPassword } from "../utils/password";
import {
  issueAndSendOtp,
  NotificationProviders,
  verifyAndConsumeOtp,
} from "./otp.service";

export class AuthError extends Error {
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

const isPgUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: string }).code === "23505";

const PUBLIC_USER_COLUMNS =
  "id, name, email, email_verified, account_status, auth_provider, created_at";

const toPublicUser = (row: UserRow | PublicUser): PublicUser => ({
  id: row.id,
  name: row.name,
  email: row.email,
  email_verified: row.email_verified,
  account_status: row.account_status,
  auth_provider: row.auth_provider,
  created_at: row.created_at,
});

const isAllowedGoogleRedirectUri = (redirectUri: string): boolean => {
  let parsed: URL;
  try {
    parsed = new URL(redirectUri);
  } catch {
    return false;
  }

  const allowedOrigins = new Set<string>([
    ...(process.env.NODE_ENV !== "production"
      ? ["http://localhost:3000", "http://127.0.0.1:3000"]
      : []),
    ...(process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.split(",")
          .map((o) => o.trim())
          .filter(Boolean)
      : []),
    ...(process.env.GOOGLE_ALLOWED_REDIRECT_ORIGINS
      ? process.env.GOOGLE_ALLOWED_REDIRECT_ORIGINS.split(",")
          .map((o) => o.trim())
          .filter(Boolean)
      : []),
  ]);

  return allowedOrigins.has(parsed.origin);
};

/**
 * Registers a pending user (Email + Password), hashes password, sends a 6-digit email OTP,
 * and requires OTP verification before activating the account.
 */
export const registerUser = async (
  input: SignupInput,
  providers?: NotificationProviders
): Promise<{
  user: PublicUser;
  email: string;
  otpExpiresInMinutes: number;
  resendCooldownSeconds: number;
}> => {
  const emailProvider = providers?.emailProvider ?? defaultEmailProvider;

  if (!emailProvider.isConfigured()) {
    throw new ProviderNotConfiguredError(
      "Email OTP delivery is not configured. Set EMAIL_PROVIDER_API_KEY and EMAIL_FROM in server/.env (or use Sign up with Google)."
    );
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedName = input.name.trim();

  const existing = await query<{ id: string }>(
    "SELECT id FROM users WHERE email = $1 LIMIT 1",
    [normalizedEmail]
  );

  if (existing.rows.length > 0) {
    throw new AuthError("An account with this email already exists", 409);
  }

  const passwordHash = await hashPassword(input.password);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query<PublicUser>(
      `INSERT INTO users (
         name, email, email_verified, account_status, auth_provider, password_hash
       )
       VALUES ($1, $2, FALSE, 'pending', 'local', $3)
       RETURNING ${PUBLIC_USER_COLUMNS}`,
      [normalizedName, normalizedEmail, passwordHash]
    );

    const user = toPublicUser(inserted.rows[0]);

    const otpDelivery = await issueAndSendOtp({
      userId: user.id,
      destination: normalizedEmail,
      purpose: "email_signup",
      userName: user.name,
      client,
      providers: { emailProvider },
    });

    await client.query("COMMIT");

    return {
      user,
      email: normalizedEmail,
      otpExpiresInMinutes: otpDelivery.expiresInMinutes,
      resendCooldownSeconds: otpDelivery.cooldownSeconds,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (isPgUniqueViolation(error)) {
      throw new AuthError("An account with this email already exists", 409);
    }
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Verifies the signup email OTP, activates the account, and issues a JWT.
 */
export const verifySignupOtp = async (
  input: VerifySignupOtpInput
): Promise<{ user: PublicUser; activated: boolean; token: string }> => {
  const normalizedEmail = input.email.trim().toLowerCase();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const found = await client.query<UserRow>(
      `SELECT ${PUBLIC_USER_COLUMNS}, google_id, password_hash, updated_at
       FROM users
       WHERE email = $1
       FOR UPDATE`,
      [normalizedEmail]
    );

    const user = found.rows[0];
    if (!user || user.account_status === "suspended") {
      throw new AuthError("Invalid or expired verification code", 400);
    }

    const otpCheck = await verifyAndConsumeOtp({
      userId: user.id,
      destination: normalizedEmail,
      purpose: "email_signup",
      otp: input.otp.trim(),
      client,
    });

    if (!otpCheck.valid) {
      await client.query("COMMIT");
      throw otpCheck.error;
    }

    const updated = await client.query<PublicUser>(
      `UPDATE users
       SET
         email_verified = TRUE,
         account_status = 'active',
         updated_at = NOW()
       WHERE id = $1
       RETURNING ${PUBLIC_USER_COLUMNS}`,
      [user.id]
    );

    await client.query("COMMIT");

    const publicUser = toPublicUser(updated.rows[0]);
    const token = signToken(publicUser.id);
    return { user: publicUser, activated: true, token };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Resends the signup email OTP for a pending registration.
 */
export const resendSignupOtp = async (
  input: ResendSignupOtpInput,
  providers?: NotificationProviders
): Promise<{
  sent: boolean;
  expiresInMinutes?: number;
  cooldownSeconds?: number;
}> => {
  const emailProvider = providers?.emailProvider ?? defaultEmailProvider;

  if (!emailProvider.isConfigured()) {
    throw new ProviderNotConfiguredError(
      "Email OTP delivery is not configured. Set EMAIL_PROVIDER_API_KEY and EMAIL_FROM in server/.env."
    );
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const found = await query<PublicUser>(
    `SELECT ${PUBLIC_USER_COLUMNS}
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [normalizedEmail]
  );

  const user = found.rows[0];
  if (!user || user.account_status !== "pending" || user.email_verified) {
    return { sent: false };
  }

  const delivery = await issueAndSendOtp({
    userId: user.id,
    destination: normalizedEmail,
    purpose: "email_signup",
    userName: user.name,
    providers: { emailProvider },
  });

  return {
    sent: true,
    expiresInMinutes: delivery.expiresInMinutes,
    cooldownSeconds: delivery.cooldownSeconds,
  };
};

/**
 * Authenticates an active, email-verified user via Email + Password.
 */
export const loginWithPassword = async (
  input: PasswordLoginInput
): Promise<{ token: string; user: PublicUser }> => {
  const normalizedEmail = (input.email ?? input.identifier ?? "")
    .trim()
    .toLowerCase();

  const result = await query<UserRow>(
    `SELECT ${PUBLIC_USER_COLUMNS}, google_id, password_hash, updated_at
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );

  const user = result.rows[0];
  if (!user) {
    throw new AuthError("Invalid email or password", 401);
  }

  if (!user.password_hash) {
    throw new AuthError(
      "This account uses Google Sign-In. Please continue with Google or log in with Email OTP.",
      400
    );
  }

  const isPasswordValid = await comparePassword(
    input.password,
    user.password_hash
  );
  if (!isPasswordValid) {
    throw new AuthError("Invalid email or password", 401);
  }

  if (user.account_status === "suspended") {
    throw new AuthError("This account is unavailable.", 403);
  }

  if (user.account_status !== "active" || !user.email_verified) {
    throw new AuthError(
      "Your account is not verified yet. Please verify your email OTP to activate your account.",
      403,
      {
        verificationRequired: true,
        email: normalizedEmail,
      }
    );
  }

  const token = signToken(user.id);
  return { token, user: toPublicUser(user) };
};

/**
 * Requests an email login OTP for an active verified account.
 */
export const requestLoginOtp = async (
  input: RequestLoginOtpInput,
  providers?: NotificationProviders
): Promise<{ expiresInMinutes?: number; cooldownSeconds?: number }> => {
  const emailProvider = providers?.emailProvider ?? defaultEmailProvider;

  if (!emailProvider.isConfigured()) {
    throw new ProviderNotConfiguredError(
      "Email OTP delivery is not configured. Set EMAIL_PROVIDER_API_KEY and EMAIL_FROM in server/.env."
    );
  }

  const normalizedEmail = input.email.trim().toLowerCase();

  const result = await query<PublicUser>(
    `SELECT ${PUBLIC_USER_COLUMNS}
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [normalizedEmail]
  );

  const user = result.rows[0];
  if (!user || user.account_status !== "active" || !user.email_verified) {
    return {};
  }

  return issueAndSendOtp({
    userId: user.id,
    destination: normalizedEmail,
    purpose: "email_login",
    userName: user.name,
    providers: { emailProvider },
  });
};

/**
 * Verifies an email login OTP and issues a JWT.
 */
export const verifyLoginOtp = async (
  input: VerifyLoginOtpInput
): Promise<{ token: string; user: PublicUser }> => {
  const normalizedEmail = input.email.trim().toLowerCase();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const found = await client.query<PublicUser>(
      `SELECT ${PUBLIC_USER_COLUMNS}
       FROM users
       WHERE email = $1
       FOR UPDATE`,
      [normalizedEmail]
    );

    const user = found.rows[0];
    if (!user || user.account_status !== "active" || !user.email_verified) {
      throw new AuthError("Invalid or expired verification code", 401);
    }

    const otpCheck = await verifyAndConsumeOtp({
      userId: user.id,
      destination: normalizedEmail,
      purpose: "email_login",
      otp: input.otp.trim(),
      client,
    });

    if (!otpCheck.valid) {
      await client.query("COMMIT");
      throw otpCheck.error;
    }

    await client.query("COMMIT");

    const token = signToken(user.id);
    return { token, user: toPublicUser(user) };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Generates Google OAuth consent screen URL after checking allowed redirect origins.
 */
export const getGoogleAuthorizationUrl = (
  params: { redirectUri: string; state: string },
  googleProvider: GoogleOAuthProvider = defaultGoogleProvider
): string => {
  if (!isAllowedGoogleRedirectUri(params.redirectUri)) {
    throw new AuthError("Invalid Google OAuth redirect URI", 400);
  }
  return googleProvider.getAuthorizationUrl(params);
};

/**
 * Exchanges Google authorization code for a verified profile, creates or links the user
 * in PostgreSQL, and issues a ViralLens JWT.
 */
export const authenticateWithGoogle = async (
  input: GoogleExchangeInput,
  googleProvider: GoogleOAuthProvider = defaultGoogleProvider
): Promise<{ token: string; user: PublicUser; isNewUser: boolean }> => {
  if (!isAllowedGoogleRedirectUri(input.redirectUri)) {
    throw new AuthError("Invalid Google OAuth redirect URI", 400);
  }

  const profile = await googleProvider.exchangeCodeForUser({
    code: input.code,
    redirectUri: input.redirectUri,
  });

  if (!profile.emailVerified) {
    throw new AuthError(
      "Your Google account email must be verified to sign in.",
      403
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const found = await client.query<UserRow>(
      `SELECT ${PUBLIC_USER_COLUMNS}, google_id, password_hash, updated_at
       FROM users
       WHERE google_id = $1 OR email = $2
       ORDER BY (google_id = $1) DESC
       LIMIT 1
       FOR UPDATE`,
      [profile.googleId, profile.email]
    );

    const existing = found.rows[0];

    if (existing) {
      if (existing.account_status === "suspended") {
        throw new AuthError("This account is unavailable.", 403);
      }

      if (existing.google_id && existing.google_id !== profile.googleId) {
        throw new AuthError(
          "This email is already linked to a different Google account.",
          409
        );
      }

      const nextProvider = existing.password_hash ? "both" : "google";
      const updated = await client.query<PublicUser>(
        `UPDATE users
         SET
           google_id = COALESCE(google_id, $2),
           email = COALESCE(email, $3),
           email_verified = TRUE,
           account_status = 'active',
           auth_provider = $4,
           updated_at = NOW()
         WHERE id = $1
         RETURNING ${PUBLIC_USER_COLUMNS}`,
        [existing.id, profile.googleId, profile.email, nextProvider]
      );

      await client.query("COMMIT");

      const publicUser = toPublicUser(updated.rows[0]);
      return {
        token: signToken(publicUser.id),
        user: publicUser,
        isNewUser: false,
      };
    }

    const inserted = await client.query<PublicUser>(
      `INSERT INTO users (
         name, email, google_id, auth_provider, email_verified,
         account_status, password_hash
       )
       VALUES ($1, $2, $3, 'google', TRUE, 'active', NULL)
       RETURNING ${PUBLIC_USER_COLUMNS}`,
      [profile.name, profile.email, profile.googleId]
    );

    await client.query("COMMIT");

    const publicUser = toPublicUser(inserted.rows[0]);
    return {
      token: signToken(publicUser.id),
      user: publicUser,
      isNewUser: true,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (isPgUniqueViolation(error)) {
      throw new AuthError(
        "An account with this email or Google account already exists",
        409
      );
    }
    throw error;
  } finally {
    client.release();
  }
};

export const loginUser = loginWithPassword;

export const getUserById = async (userId: string): Promise<PublicUser> => {
  const result = await query<PublicUser>(
    `SELECT ${PUBLIC_USER_COLUMNS}
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const user = result.rows[0];
  if (!user) {
    throw new AuthError("Authenticated user not found", 401);
  }

  return toPublicUser(user);
};
