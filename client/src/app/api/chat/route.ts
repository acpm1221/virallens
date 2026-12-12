import { proxyAuthenticatedJson } from "@/lib/server-api";

export async function GET() {
  return proxyAuthenticatedJson("/api/chat", { method: "GET" });
}

export async function POST(request: Request) {
  const body = await request.text();
  return proxyAuthenticatedJson("/api/chat", {
    method: "POST",
    body,
    signal: request.signal,
  });
}

export async function DELETE() {
  return proxyAuthenticatedJson("/api/chat", { method: "DELETE" });
}
