import { proxyAuthenticatedJson } from "@/lib/server-api";

export async function GET() {
  return proxyAuthenticatedJson("/api/auth/me", { method: "GET" });
}
