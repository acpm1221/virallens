import { query } from "../config/db";
import {
  LoginInput,
  PublicUser,
  SignupInput,
  UserRow,
} from "../types/auth.types";
import { signToken } from "../utils/jwt";
import { normalizePhoneNumber } from "../validators/auth.validator";
import { comparePassword, hashPassword } from "../utils/password";

export class AuthError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

const isPgUniqueViolation = (error: unknown): boolean => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  );
};

/**
 * Registers a new user after checking for duplicate email and hashing the password.
 */
export const registerUser = async (input: SignupInput): Promise<PublicUser> => {
  const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;
  const normalizedPhone = input.phoneNumber
    ? normalizePhoneNumber(input.phoneNumber)
    : null;
  const normalizedName = input.name.trim();

  if (!normalizedEmail && !normalizedPhone) {
    throw new AuthError(
      "Please provide an email address or a mobile number",
      400
    );
  }

  if (normalizedEmail) {
    const existingEmail = await query<{ id: string }>(
      "SELECT id FROM users WHERE email = $1",
      [normalizedEmail]
    );
    if (existingEmail.rows.length > 0) {
      throw new AuthError("An account with this email already exists", 409);
    }
  }

  if (normalizedPhone) {
    const existingPhone = await query<{ id: string }>(
      "SELECT id FROM users WHERE phone_number = $1",
      [normalizedPhone]
    );
    if (existingPhone.rows.length > 0) {
      throw new AuthError(
        "An account with this mobile number already exists",
        409
      );
    }
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const result = await query<PublicUser>(
      `INSERT INTO users (name, email, phone_number, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, phone_number, created_at`,
      [normalizedName, normalizedEmail, normalizedPhone, passwordHash]
    );

    return result.rows[0];
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      const constraint = (error as { constraint?: string }).constraint ?? "";
      if (constraint.includes("phone")) {
        throw new AuthError(
          "An account with this mobile number already exists",
          409
        );
      }
      throw new AuthError(
        "An account with this email or mobile number already exists",
        409
      );
    }
    throw error;
  }
};

/**
 * Authenticates a user by email and password and returns a signed JWT with user details.
 */
export const loginUser = async (
  input: LoginInput
): Promise<{ token: string; user: PublicUser }> => {
  const rawIdentifier = (
    input.identifier ??
    input.email ??
    input.phoneNumber ??
    ""
  ).trim();

  const isEmail = rawIdentifier.includes("@");
  const lookupValue = isEmail
    ? rawIdentifier.toLowerCase()
    : normalizePhoneNumber(rawIdentifier);

  const result = await query<UserRow>(
    `SELECT id, name, email, phone_number, password_hash, created_at
     FROM users
     WHERE ${isEmail ? "email" : "phone_number"} = $1`,
    [lookupValue]
  );

  const user = result.rows[0];
  if (!user) {
    throw new AuthError("Invalid email, mobile number, or password", 401);
  }

  const isPasswordValid = await comparePassword(
    input.password,
    user.password_hash
  );
  if (!isPasswordValid) {
    throw new AuthError("Invalid email, mobile number, or password", 401);
  }

  const token = signToken(user.id);

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone_number: user.phone_number,
      created_at: user.created_at,
    },
  };
};

/**
 * Retrieves a user's public profile by ID.
 */
export const getUserById = async (userId: string): Promise<PublicUser> => {
  const result = await query<PublicUser>(
    `SELECT id, name, email, phone_number, created_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const user = result.rows[0];
  if (!user) {
    throw new AuthError("User not found", 404);
  }

  return user;
};
