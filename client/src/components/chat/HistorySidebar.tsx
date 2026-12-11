"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { History, Loader2, Pin, PinOff, Trash2, X } from "lucide-react";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { ApiError } from "@/lib/api-client";
import { chatService } from "@/services/chat.service";
import { ConversationSummary } from "@/types/chat.types";
import { formatDate } from "@/utils/formatters";

interface HistorySidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

type DeleteTarget =
  | { type: "single"; conversation: ConversationSummary }
  | { type: "all" }
  | null;

export function HistorySidebar({ isOpen, onClose }: HistorySidebarProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const list = await chatService.listConversations();
        if (active) {
          setConversations(list);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load chat history."
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    load();

    const handleRefresh = () => {
      load();
    };
    window.addEventListener("virallens:history-updated", handleRefresh);

    return () => {
      active = false;
      window.removeEventListener("virallens:history-updated", handleRefresh);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleteTarget) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, deleteTarget, onClose]);

  const sortedByRecent = [...conversations].sort(
    (a, b) =>
      new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  );
  const pinnedConversations = sortedByRecent.filter((c) => c.isPinned);
  const recentConversations = sortedByRecent.filter((c) => !c.isPinned);

  const handleSelectConversation = (conversationId: string) => {
    if (pathname === "/chat") {
      window.dispatchEvent(
        new CustomEvent("virallens:select-conversation", {
          detail: { conversationId },
        })
      );
    } else {
      router.push(`/chat?conversationId=${encodeURIComponent(conversationId)}`);
    }
    onClose();
  };

  const handleTogglePin = async (
    event: React.MouseEvent,
    conv: ConversationSummary
  ) => {
    event.stopPropagation();
    if (pinningId) return;

    const nextPinned = !conv.isPinned;
    setPinningId(conv.conversationId);
    setError(null);

    setConversations((prev) =>
      prev.map((item) =>
        item.conversationId === conv.conversationId
          ? { ...item, isPinned: nextPinned }
          : item
      )
    );

    try {
      await chatService.setConversationPinned(conv.conversationId, nextPinned);
    } catch (err) {
      setConversations((prev) =>
        prev.map((item) =>
          item.conversationId === conv.conversationId
            ? { ...item, isPinned: conv.isPinned }
            : item
        )
      );
      setError(
        err instanceof ApiError ? err.message : "Failed to update pin status."
      );
    } finally {
      setPinningId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setError(null);

    try {
      if (deleteTarget.type === "all") {
        await chatService.clearAllConversations();
        setConversations([]);
        window.dispatchEvent(
          new CustomEvent("virallens:conversation-deleted", {
            detail: { all: true },
          })
        );
      } else {
        const targetId = deleteTarget.conversation.conversationId;
        await chatService.deleteConversation(targetId);
        setConversations((prev) =>
          prev.filter((item) => item.conversationId !== targetId)
        );
        window.dispatchEvent(
          new CustomEvent("virallens:conversation-deleted", {
            detail: { conversationId: targetId },
          })
        );
      }
      setDeleteTarget(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to delete chat history."
      );
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const renderConversationRow = (conv: ConversationSummary) => (
    <li
      key={conv.conversationId}
      className="group flex items-center justify-between gap-1.5 rounded-xl px-3 py-2.5 transition-colors hover:bg-slate-100"
    >
      <button
        type="button"
        onClick={() => handleSelectConversation(conv.conversationId)}
        className="min-w-0 flex-1 text-left focus:outline-none"
      >
        <p className="truncate text-sm font-medium text-slate-800">
          {conv.title}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400">
          {conv.messageCount} msgs • {formatDate(conv.lastMessageAt)}
        </p>
      </button>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={(e) => handleTogglePin(e, conv)}
          disabled={pinningId === conv.conversationId}
          aria-label={conv.isPinned ? "Unpin conversation" : "Pin conversation"}
          title={conv.isPinned ? "Unpin" : "Pin to top"}
          className={`rounded-lg p-1.5 transition-colors ${
            conv.isPinned
              ? "bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
              : "text-slate-400 opacity-100 hover:bg-white hover:text-indigo-600 sm:opacity-0 sm:group-hover:opacity-100"
          }`}
        >
          {conv.isPinned ? (
            <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDeleteTarget({ type: "single", conversation: conv });
          }}
          aria-label="Delete conversation"
          title="Delete chat"
          className="rounded-lg p-1.5 text-slate-400 opacity-100 transition-colors hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  );

  return (
    <>
      <div
        className={`fixed inset-0 z-50 flex transition-opacity duration-200 ${
          isOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!isOpen}
      >
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px]"
          onClick={onClose}
        />

        {/* History Slide-out Sidebar from the left edge */}
        <aside
          className={`relative z-50 flex h-full w-80 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 ease-out ${
            isOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          aria-label="Chat history"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <History className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <span>History</span>
            </div>
            <div className="flex items-center gap-1">
              {conversations.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget({ type: "all" })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50"
                  title="Clear all chat history"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear all
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close history sidebar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4">
            {error && (
              <div
                role="alert"
                className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {error}
              </div>
            )}

            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin text-indigo-600"
                  aria-hidden="true"
                />
                Loading history...
              </div>
            ) : conversations.length === 0 ? (
              <p className="px-3 py-10 text-center text-xs text-slate-500">
                No chat history yet. Start a new chat and ask a question!
              </p>
            ) : (
              <div className="space-y-6">
                {pinnedConversations.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                      <Pin className="h-3 w-3" aria-hidden="true" />
                      <span>Pinned ({pinnedConversations.length})</span>
                    </div>
                    <ul className="space-y-1 rounded-xl border border-indigo-100 bg-indigo-50/30 p-1">
                      {pinnedConversations.map(renderConversationRow)}
                    </ul>
                  </div>
                )}

                <div>
                  <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recent ({recentConversations.length})
                  </div>
                  {recentConversations.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-slate-400">
                      All conversations are pinned above.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {recentConversations.map(renderConversationRow)}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.type === "all"
            ? "Clear all chat history?"
            : "Delete conversation?"
        }
        description={
          deleteTarget?.type === "all"
            ? "This will permanently delete all of your saved conversations and messages. Your uploaded documents will not be affected."
            : deleteTarget?.type === "single"
              ? `This will permanently delete "${deleteTarget.conversation.title}" and all of its messages.`
              : ""
        }
        confirmLabel={
          deleteTarget?.type === "all" ? "Clear All" : "Delete Chat"
        }
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
