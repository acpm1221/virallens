import { proxyAuthenticatedJson } from "@/lib/server-api";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyAuthenticatedJson(
    `/api/documents/${encodeURIComponent(id)}/reprocess`,
    { method: "POST" }
  );
}
