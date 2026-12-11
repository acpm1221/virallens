import { proxyAuthenticatedJson } from "@/lib/server-api";

interface RouteContext {
  params: Promise<{ conversationId: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const { conversationId } = await context.params;
  return proxyAuthenticatedJson(
    `/api/chat/${encodeURIComponent(conversationId)}`,
    { method: "GET" }
  );
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { conversationId } = await context.params;
  return proxyAuthenticatedJson(
    `/api/chat/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" }
  );
}
