export type AccountStatus = "pending" | "active" | "suspended";
export type AuthProviderType = "local" | "google" | "both";

export interface User {
  id: string;
  name: string;
  email: string;
  email_verified: boolean;
  account_status: AccountStatus;
  auth_provider: AuthProviderType;
  created_at: string;
}

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface VerifySignupOtpPayload {
  email: string;
  otp: string;
}

export interface ResendSignupOtpPayload {
  email: string;
}

export interface PasswordLoginPayload {
  email: string;
  password: string;
}

export interface RequestLoginOtpPayload {
  email: string;
}

export interface VerifyLoginOtpPayload {
  email: string;
  otp: string;
}

export type LoginPayload = PasswordLoginPayload;

export interface AuthResponse {
  success: boolean;
  message?: string;
  user?: User;
  activated?: boolean;
  verificationRequired?: boolean;
  email?: string;
  otpExpiresInMinutes?: number;
  resendCooldownSeconds?: number;
  retryAfterSeconds?: number;
  errors?: Array<{ field: string; message: string }>;
}
