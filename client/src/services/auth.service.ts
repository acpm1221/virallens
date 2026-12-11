import { apiRequest } from "@/lib/api-client";
import {
  AuthResponse,
  PasswordLoginPayload,
  RequestLoginOtpPayload,
  ResendSignupOtpPayload,
  SignupPayload,
  User,
  VerifyLoginOtpPayload,
  VerifySignupOtpPayload,
} from "@/types/auth.types";

export const authService = {
  async signup(payload: SignupPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async verifySignupOtp(
    payload: VerifySignupOtpPayload
  ): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/verify-signup-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async resendSignupOtp(
    payload: ResendSignupOtpPayload
  ): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/resend-signup-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async loginWithPassword(
    payload: PasswordLoginPayload
  ): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/login/password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async requestLoginOtp(
    payload: RequestLoginOtpPayload
  ): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/login/request-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async verifyLoginOtp(payload: VerifyLoginOtpPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/login/verify-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async login(payload: PasswordLoginPayload): Promise<AuthResponse> {
    return this.loginWithPassword(payload);
  },

  async logout(): Promise<void> {
    await apiRequest<{ success: boolean }>("/api/auth/logout", {
      method: "POST",
    });
  },

  async getCurrentUser(): Promise<User | null> {
    try {
      const res = await apiRequest<{ success: boolean; user?: User }>(
        "/api/auth/me",
        { method: "GET" }
      );
      return res.user ?? null;
    } catch {
      return null;
    }
  },
};
