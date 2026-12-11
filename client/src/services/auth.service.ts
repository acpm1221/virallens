import { apiRequest } from "@/lib/api-client";
import {
  AuthResponse,
  LoginPayload,
  SignupPayload,
  User,
} from "@/types/auth.types";

export const authService = {
  async signup(payload: SignupPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async login(payload: LoginPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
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
