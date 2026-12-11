import { proxyAuthenticatedJson } from "@/lib/server-api";

export async function GET() {
  return proxyAuthenticatedJson("/api/documents", { method: "GET" });
}
