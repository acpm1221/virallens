export interface User {
  id: string;
  name: string;
  email: string | null;
  phone_number: string | null;
  created_at: string;
}

export interface SignupPayload {
  name: string;
  email?: string;
  phoneNumber?: string;
  password: string;
}

export interface LoginPayload {
  identifier?: string;
  email?: string;
  phoneNumber?: string;
  password: string;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  user?: User;
  errors?: Array<{ field: string; message: string }>;
}
