import { proxyAuthenticatedJson } from "@/lib/server-api";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyAuthenticatedJson(`/api/documents/${encodeURIComponent(id)}`, {
    method: "GET",
  });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyAuthenticatedJson(`/api/documents/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
