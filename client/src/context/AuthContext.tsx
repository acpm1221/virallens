"use client";

import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { authService } from "@/services/auth.service";
import {
  AuthResponse,
  PasswordLoginPayload,
  SignupPayload,
  User,
  VerifyLoginOtpPayload,
  VerifySignupOtpPayload,
} from "@/types/auth.types";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  setAuthenticatedUser: (user: User | null) => void;
  refreshUser: () => Promise<User | null>;
  login: (payload: PasswordLoginPayload) => Promise<User>;
  loginWithOtp: (payload: VerifyLoginOtpPayload) => Promise<User>;
  signup: (payload: SignupPayload) => Promise<AuthResponse>;
  verifySignupOtp: (payload: VerifySignupOtpPayload) => Promise<User>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined
);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const setAuthenticatedUser = useCallback((nextUser: User | null) => {
    setUser(nextUser);
  }, []);

  const refreshUser = useCallback(async () => {
    const currentUser = await authService.getCurrentUser();
    setUser(currentUser);
    return currentUser;
  }, []);

  useEffect(() => {
    let active = true;
    authService
      .getCurrentUser()
      .then((currentUser) => {
        if (active) {
          setUser(currentUser);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (payload: PasswordLoginPayload) => {
    const res = await authService.loginWithPassword(payload);
    if (!res.user) {
      throw new Error("Invalid response from login endpoint.");
    }
    setUser(res.user);
    return res.user;
  }, []);

  const loginWithOtp = useCallback(async (payload: VerifyLoginOtpPayload) => {
    const res = await authService.verifyLoginOtp(payload);
    if (!res.user) {
      throw new Error("Invalid response from OTP login endpoint.");
    }
    setUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(async (payload: SignupPayload) => {
    return authService.signup(payload);
  }, []);

  const verifySignupOtp = useCallback(
    async (payload: VerifySignupOtpPayload) => {
      const res = await authService.verifySignupOtp(payload);
      if (!res.user) {
        throw new Error("Invalid response from signup OTP verification.");
      }
      setUser(res.user);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      setAuthenticatedUser,
      refreshUser,
      login,
      loginWithOtp,
      signup,
      verifySignupOtp,
      logout,
    }),
    [
      user,
      isLoading,
      setAuthenticatedUser,
      refreshUser,
      login,
      loginWithOtp,
      signup,
      verifySignupOtp,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
