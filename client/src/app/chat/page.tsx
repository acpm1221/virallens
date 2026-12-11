import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { ChatWorkspace } from "@/components/chat/ChatWorkspace";
import { AppShell } from "@/components/dashboard/AppShell";

export default function ChatPage() {
  return (
    <AuthGuard mode="protected">
      <AppShell>
        <Suspense
          fallback={
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              <Loader2
                className="mr-2 h-4 w-4 animate-spin text-indigo-600"
                aria-hidden="true"
              />
              Loading chat workspace...
            </div>
          }
        >
          <ChatWorkspace />
        </Suspense>
      </AppShell>
    </AuthGuard>
  );
}
