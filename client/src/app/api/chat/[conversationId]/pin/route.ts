import { proxyAuthenticatedJson } from "@/lib/server-api";

interface RouteContext {
  params: Promise<{ conversationId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const { conversationId } = await context.params;
  const body = await request.text();
  return proxyAuthenticatedJson(
    `/api/chat/${encodeURIComponent(conversationId)}/pin`,
    {
      method: "PATCH",
      body,
    }
  );
}
