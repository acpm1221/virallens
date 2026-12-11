import { proxyAuthPost } from "@/lib/server-api";

export async function POST(request: Request) {
  return proxyAuthPost("/api/auth/resend-signup-otp", request);
}
