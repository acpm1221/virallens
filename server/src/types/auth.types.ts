import { Request } from "express";

export interface UserRow {
  id: string;
  name: string;
  email: string | null;
  phone_number: string | null;
  password_hash: string;
  created_at: Date;
  updated_at: Date;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string | null;
  phone_number: string | null;
  created_at: Date;
}

export interface SignupInput {
  name: string;
  email?: string;
  phoneNumber?: string;
  password: string;
}

export interface LoginInput {
  identifier?: string;
  email?: string;
  phoneNumber?: string;
  password: string;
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
