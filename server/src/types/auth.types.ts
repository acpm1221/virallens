import { Request } from "express";

export type AccountStatus = "pending" | "active" | "suspended";
export type AuthProviderType = "local" | "google" | "both";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  email_verified: boolean;
  account_status: AccountStatus;
  auth_provider: AuthProviderType;
  google_id: string | null;
  password_hash: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  email_verified: boolean;
  account_status: AccountStatus;
  auth_provider: AuthProviderType;
  created_at: Date;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface VerifySignupOtpInput {
  email: string;
  otp: string;
}

export interface ResendSignupOtpInput {
  email: string;
}

export interface PasswordLoginInput {
  email?: string;
  identifier?: string;
  password: string;
}

export interface RequestLoginOtpInput {
  email: string;
}

export interface VerifyLoginOtpInput {
  email: string;
  otp: string;
}

export interface GoogleExchangeInput {
  code: string;
  redirectUri: string;
}

export interface AuthJwtPayload {
  sub: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}
