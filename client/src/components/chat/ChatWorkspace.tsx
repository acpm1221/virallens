"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowUp,
  Check,
  Copy,
  FileText,
  Layers,
  Loader2,
  Paperclip,
  Pencil,
  Sparkles,
  Square,
  UploadCloud,
  X,
} from "lucide-react";
import { FormattedAnswer } from "@/components/chat/FormattedAnswer";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api-client";
import { chatService } from "@/services/chat.service";
import { documentService } from "@/services/document.service";
import { ChatMessage } from "@/types/chat.types";
import { DocumentItem } from "@/types/document.types";
import {
  ACCEPT_FILE_ATTRIBUTE,
  formatDate,
  formatFileSize,
  formatQueryTime,
  MAX_UPLOAD_FILES,
  validateUploadFiles,
} from "@/utils/formatters";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface SubmitQuestionOptions {
  baseMessages?: ChatMessage[];
  rollbackMessages?: ChatMessage[];
  editFromMessageId?: string;
  preserveComposerText?: boolean;
}

const STARTER_PROMPTS = [
  {
    title: "Summarize key takeaways",
    prompt: "Summarize the main points and key takeaways from my documents.",
  },
  {
    title: "Find dates, rules & policies",
    prompt:
      "What are the important policies, deadlines, or rules mentioned in my files?",
  },
  {
    title: "Explain in simple terms",
    prompt: "Explain the core topic of my uploaded documents in simple words.",
  },
];

export function ChatWorkspace() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialDocId = searchParams.get("documentId");
  const initialConversationId = searchParams.get("conversationId");

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(
    initialDocId ? [initialDocId] : []
  );
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(initialConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");

  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [isLoadingHistory, setIsLoadingHistory] = useState(
    Boolean(initialConversationId)
  );
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [showSourcesMenu, setShowSourcesMenu] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const msgCounterRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef(0);
  const pendingUserMsgIdRef = useRef<string | null>(null);
  const pendingQuestionTextRef = useRef<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const readyDocuments = documents.filter((doc) => doc.status === "completed");
  const hasReadyDocuments = readyDocuments.length > 0;
  const needsDocumentForNewChat =
    activeConversationId === null && selectedDocIds.length === 0;
  const canChat =
    !isLoadingMeta && hasReadyDocuments && !needsDocumentForNewChat;
  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";

  const stopGenerating = useCallback(
    (options?: { keepPendingUserMsgId?: string; restoreToComposer?: boolean }) => {
      activeRequestIdRef.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      const pendingId = pendingUserMsgIdRef.current;
      const pendingText = pendingQuestionTextRef.current;
      pendingUserMsgIdRef.current = null;
      pendingQuestionTextRef.current = null;
      setIsSending(false);

      if (pendingId && options?.keepPendingUserMsgId !== pendingId) {
        setMessages((prev) => prev.filter((item) => item.id !== pendingId));
        if (options?.restoreToComposer && pendingText) {
          setQuestion(pendingText);
        }
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadConversationById = useCallback(async (conversationId: string) => {
    setError(null);
    setEditingMessageId(null);
    setEditingText("");
    setIsLoadingHistory(true);
    try {
      const loadedMessages =
        await chatService.getConversationMessages(conversationId);
      setActiveConversationId(conversationId);
      setMessages(loadedMessages);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load conversation messages."
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    documentService
      .listDocuments()
      .then((docs) => {
        if (active) {
          setDocuments(docs);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load your documents."
          );
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingMeta(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!initialConversationId) return;
    let active = true;

    chatService
      .getConversationMessages(initialConversationId)
      .then((loadedMessages) => {
        if (active) {
          setActiveConversationId(initialConversationId);
          setMessages(loadedMessages);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load conversation messages."
          );
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingHistory(false);
        }
      });

    return () => {
      active = false;
    };
  }, [initialConversationId]);

  useEffect(() => {
    const handleNewChatEvent = () => {
      if (isSending) return;
      setActiveConversationId(null);
      setSelectedDocIds([]);
      setQuestion("");
      setShowSourcesMenu(false);
      setMessages([]);
      setEditingMessageId(null);
      setEditingText("");
      setError(null);
      setUploadNotice(null);
    };

    const handleSelectConversationEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ conversationId?: string }>;
      const convId = customEvent.detail?.conversationId;
      if (convId && !isSending) {
        loadConversationById(convId);
      }
    };

    const handleConversationDeletedEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{
        conversationId?: string;
        all?: boolean;
      }>;
      if (
        customEvent.detail?.all ||
        (customEvent.detail?.conversationId &&
          customEvent.detail.conversationId === activeConversationId)
      ) {
        setActiveConversationId(null);
        setSelectedDocIds([]);
        setQuestion("");
        setShowSourcesMenu(false);
        setMessages([]);
        setEditingMessageId(null);
        setEditingText("");
        setError(null);
      }

      documentService
        .listDocuments()
        .then((docs) => {
          setDocuments(docs);
          const readyIds = new Set(
            docs.filter((d) => d.status === "completed").map((d) => d.id)
          );
          setSelectedDocIds((prev) => prev.filter((id) => readyIds.has(id)));
        })
        .catch(() => {
          // Ignore silent refresh errors after deletion.
        });
    };

    window.addEventListener("virallens:new-chat", handleNewChatEvent);
    window.addEventListener(
      "virallens:select-conversation",
      handleSelectConversationEvent
    );
    window.addEventListener(
      "virallens:conversation-deleted",
      handleConversationDeletedEvent
    );

    return () => {
      window.removeEventListener("virallens:new-chat", handleNewChatEvent);
      window.removeEventListener(
        "virallens:select-conversation",
        handleSelectConversationEvent
      );
      window.removeEventListener(
        "virallens:conversation-deleted",
        handleConversationDeletedEvent
      );
    };
  }, [activeConversationId, isSending, loadConversationById]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const toggleDocumentScope = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId]
    );
  };

  const handleInlineUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || isUploading) return;

    const files = Array.from(fileList);
    const validationError = validateUploadFiles(files);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setUploadNotice(null);
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const response = await documentService.uploadDocuments(
        files,
        (percent) => setUploadProgress(percent)
      );

      const refreshedDocs = await documentService.listDocuments();
      setDocuments(refreshedDocs);

      const newlyReadyIds = response.documents
        .filter((d) => d.status === "completed")
        .map((d) => d.id);

      if (newlyReadyIds.length > 0) {
        setSelectedDocIds((prev) =>
          Array.from(new Set([...prev, ...newlyReadyIds]))
        );
      }

      if (response.failed.length > 0) {
        setError(
          response.failed
            .map((f) => `${f.original_name}: ${f.message}`)
            .join(" | ")
        );
      } else {
        setUploadNotice(`${response.uploaded_count} file(s) ready for chat.`);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to upload attached file(s)."
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const submitQuestion = async (
    rawQuestion: string,
    options?: SubmitQuestionOptions
  ) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isUploading) return;
    if (!canChat) {
      if (!isLoadingMeta) {
        setError("Please upload at least one document before starting a chat.");
      }
      return;
    }
    if (isSending && !options?.baseMessages) return;

    if (isSending) {
      stopGenerating();
    }

    setError(null);
    setUploadNotice(null);
    setShowSourcesMenu(false);
    setIsSending(true);

    const requestId = ++activeRequestIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    msgCounterRef.current += 1;
    const optimisticCreatedAt = new Date().toISOString();
    const optimisticUserMsg: ChatMessage = {
      id: `temp-user-${msgCounterRef.current}`,
      role: "user",
      content: trimmed,
      citations: [],
      createdAt: optimisticCreatedAt,
    };

    pendingUserMsgIdRef.current = optimisticUserMsg.id;
    pendingQuestionTextRef.current = trimmed;

    setMessages((prev) =>
      options?.baseMessages
        ? [...options.baseMessages, optimisticUserMsg]
        : [...prev, optimisticUserMsg]
    );
    if (!options?.preserveComposerText) {
      setQuestion("");
    }

    try {
      const res = await chatService.sendMessage(
        {
          conversationId: activeConversationId,
          question: trimmed,
          documentIds: selectedDocIds,
          editFromMessageId: options?.editFromMessageId,
        },
        { signal: controller.signal }
      );

      if (activeRequestIdRef.current !== requestId) {
        return;
      }

      setActiveConversationId(res.conversationId);

      msgCounterRef.current += 1;
      const resolvedUserId = res.userMessageId || optimisticUserMsg.id;
      const resolvedUserCreatedAt =
        res.userCreatedAt || optimisticUserMsg.createdAt;
      const assistantMsg: ChatMessage = {
        id: res.assistantMessageId || `assistant-${msgCounterRef.current}`,
        role: "assistant",
        content: res.answer,
        citations: res.citations,
        createdAt: "",
      };

      setMessages((prev) => [
        ...prev.map((item) =>
          item.id === optimisticUserMsg.id
            ? {
                ...item,
                id: resolvedUserId,
                createdAt: resolvedUserCreatedAt,
              }
            : item
        ),
        assistantMsg,
      ]);
      window.dispatchEvent(new Event("virallens:history-updated"));
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === "AbortError") ||
        controller.signal.aborted ||
        activeRequestIdRef.current !== requestId
      ) {
        return;
      }

      if (options?.rollbackMessages) {
        setMessages(options.rollbackMessages);
      } else {
        setMessages((prev) =>
          prev.filter((item) => item.id !== optimisticUserMsg.id)
        );
        setQuestion(trimmed);
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to get an answer right now. Please try again."
      );
    } finally {
      if (activeRequestIdRef.current === requestId) {
        abortControllerRef.current = null;
        pendingUserMsgIdRef.current = null;
        pendingQuestionTextRef.current = null;
        setIsSending(false);
      }
    }
  };

  const handleCopyQuery = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMessageId(msg.id);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedMessageId((prev) => (prev === msg.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
  };

  const handleStartEdit = (msg: ChatMessage) => {
    if (isUploading || !canChat) return;
    if (isSending) {
      stopGenerating({ keepPendingUserMsgId: msg.id });
    }
    setError(null);
    setEditingMessageId(msg.id);
    setEditingText(msg.content);
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditingText("");
  };

  const handleSaveEdit = (msg: ChatMessage) => {
    const trimmedEdited = editingText.trim();
    if (!trimmedEdited || isUploading) return;

    const previousMessages = messages;
    const targetIdx = messages.findIndex((item) => item.id === msg.id);
    const baseMessages = targetIdx >= 0 ? messages.slice(0, targetIdx) : [];
    const editFromMessageId =
      activeConversationId && UUID_REGEX.test(msg.id) ? msg.id : undefined;

    setEditingMessageId(null);
    setEditingText("");

    void submitQuestion(trimmedEdited, {
      baseMessages,
      rollbackMessages: previousMessages,
      editFromMessageId,
      preserveComposerText: true,
    });
  };

  const handleSend = (event?: React.FormEvent) => {
    event?.preventDefault();
    submitQuestion(question);
  };

  const handleTextareaKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitQuestion(question);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingOver(false);
    handleInlineUpload(event.dataTransfer.files);
  };

  return (
    <div
      className="relative flex h-[calc(100dvh-3.5rem)] flex-col bg-gradient-to-b from-slate-50/50 via-white to-white lg:h-[100dvh] dark:from-slate-950 dark:via-slate-950 dark:to-slate-900"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isUploading) setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={handleDrop}
    >
      {/* Drag-and-drop overlay */}
      {isDraggingOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-indigo-600/10 backdrop-blur-[1px]">
          <div className="rounded-2xl border-2 border-dashed border-indigo-500 bg-white px-8 py-6 text-center shadow-lg dark:bg-slate-900">
            <UploadCloud
              className="mx-auto h-8 w-8 text-indigo-600 dark:text-indigo-400"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Drop up to {MAX_UPLOAD_FILES} files to add them to this chat
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              PDF, DOCX, Excel, TXT, MD, CSV, JSON, PNG, JPG, WEBP (max 10 MB)
            </p>
          </div>
        </div>
      )}

      {/* Minimal top utility bar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 bg-white/85 px-4 py-2.5 backdrop-blur-md sm:px-6 dark:border-slate-800/80 dark:bg-slate-900/80">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/70">
            <Sparkles
              className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400"
              aria-hidden="true"
            />
            ViralLens RAG
          </span>
          <span className="truncate text-xs text-slate-500 dark:text-slate-400">
            {selectedDocIds.length === 0
              ? activeConversationId
                ? `${readyDocuments.length} ready doc${readyDocuments.length === 1 ? "" : "s"} in scope`
                : "Upload or select a document to start"
              : `Searching ${selectedDocIds.length} selected`}
          </span>
        </div>
      </div>

      {/* Scrollable Message Canvas */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div
          className={`mx-auto max-w-3xl ${
            messages.length === 0 && !isLoadingHistory
              ? "flex min-h-full flex-col justify-center"
              : ""
          }`}
        >
          {isLoadingHistory ? (
            <div className="flex items-center justify-center py-16 text-sm text-slate-500 dark:text-slate-400">
              <Loader2
                className="mr-2 h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400"
                aria-hidden="true"
              />
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col justify-center py-2 sm:py-4">
              <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
                <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 bg-clip-text text-transparent dark:from-indigo-400 dark:via-violet-400 dark:to-sky-400">
                  Hello, {firstName}
                </span>
              </h1>
              <p className="mt-1.5 text-base text-slate-500 sm:text-lg dark:text-slate-400">
                What would you like to discover from your documents?
              </p>

              {(!hasReadyDocuments || needsDocumentForNewChat) && !isLoadingMeta && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/60 px-4 py-3 text-sm text-slate-700 shadow-2xs dark:border-indigo-500/30 dark:bg-indigo-950/30 dark:text-slate-200">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Upload a document to start chatting
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Drop PDF, Word, Excel, text, or image files anywhere or
                      attach up to {MAX_UPLOAD_FILES} files below
                      {hasReadyDocuments
                        ? " (or select an existing file from Sources)."
                        : "."}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50"
                  >
                    <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload Documents</span>
                  </button>
                </div>
              )}

              <div className="mt-4 grid gap-2.5 sm:mt-5 sm:grid-cols-3">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    disabled={!canChat || isSending || isUploading}
                    onClick={() => submitQuestion(item.prompt)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/30 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:border-slate-200/80 disabled:hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/40 dark:hover:bg-slate-800/80 dark:disabled:hover:border-slate-800 dark:disabled:hover:bg-slate-900"
                  >
                    <span className="text-sm font-semibold text-slate-800 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300">
                      {item.title}
                    </span>
                    <span className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {item.prompt}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5 sm:space-y-6">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                if (isUser) {
                  const isEditingThis = editingMessageId === msg.id;
                  const isCopiedThis = copiedMessageId === msg.id;

                  if (isEditingThis) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="w-full max-w-[92%] rounded-2xl border border-indigo-300 bg-white p-3 shadow-sm sm:max-w-[78%] dark:border-indigo-500/60 dark:bg-slate-900">
                          <label
                            htmlFor={`edit-query-${msg.id}`}
                            className="sr-only"
                          >
                            Edit your query
                          </label>
                          <textarea
                            id={`edit-query-${msg.id}`}
                            autoFocus
                            rows={3}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleSaveEdit(msg);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                handleCancelEdit();
                              }
                            }}
                            className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:border-indigo-500 dark:focus:bg-slate-800"
                            placeholder="Edit your question..."
                          />
                          <div className="mt-2 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={handleCancelEdit}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={!editingText.trim() || isUploading}
                              onClick={() => handleSaveEdit(msg)}
                              className="rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-all hover:from-indigo-700 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Save &amp; Send
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  const queryTime = formatQueryTime(msg.createdAt);

                  return (
                    <div
                      key={msg.id}
                      className="group flex flex-col items-end"
                    >
                      <div className="max-w-[88%] rounded-2xl rounded-br-md bg-gradient-to-br from-indigo-600 to-violet-600 px-4 py-3 text-sm leading-relaxed text-white shadow-sm shadow-indigo-500/15 sm:max-w-[75%]">
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                      <div className="mt-1 flex items-center justify-end gap-2">
                        <div className="flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => handleCopyQuery(msg)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label="Copy query"
                            title="Copy query"
                          >
                            {isCopiedThis ? (
                              <>
                                <Check
                                  className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  Copied
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={!canChat || isUploading}
                            onClick={() => handleStartEdit(msg)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label="Edit query"
                            title={
                              isSending
                                ? "Stop generating and edit query"
                                : "Edit query"
                            }
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        </div>
                        {queryTime && (
                          <time
                            dateTime={msg.createdAt}
                            title={formatDate(msg.createdAt)}
                            className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500"
                          >
                            {queryTime}
                          </time>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-2.5 sm:gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 ring-1 ring-indigo-100 dark:from-indigo-950/70 dark:to-violet-950/70 dark:text-indigo-400 dark:ring-indigo-800/70">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 rounded-2xl border border-slate-200/80 bg-white px-4 py-4 shadow-xs sm:px-6 sm:py-5 dark:border-slate-800 dark:bg-slate-900">
                      <FormattedAnswer content={msg.content} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {isSending && (
            <div className="mt-6 flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-400 dark:ring-indigo-800/70">
                <Sparkles
                  className="h-4 w-4 animate-pulse"
                  aria-hidden="true"
                />
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <Loader2
                  className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400"
                  aria-hidden="true"
                />
                Searching your documents &amp; thinking...
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {uploadNotice && (
            <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
              <span>{uploadNotice}</span>
              <button
                type="button"
                onClick={() => setUploadNotice(null)}
                className="rounded p-1 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                aria-label="Dismiss notice"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Gemini-style Floating Prompt Composer */}
      <div className="bg-white/90 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md sm:px-6 sm:pb-4 dark:bg-slate-950/90">
        <div className="relative mx-auto max-w-3xl">
          {showSourcesMenu && (
            <div className="absolute bottom-full left-0 z-30 mb-2 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Select Sources to Search
                </span>
                <button
                  type="button"
                  onClick={() => setShowSourcesMenu(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label="Close source selector"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {readyDocuments.length === 0 ? (
                <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
                  No ready documents yet. Attach files using the paperclip
                  button.
                </p>
              ) : (
                <div className="max-h-52 space-y-1 overflow-y-auto">
                  {activeConversationId !== null && (
                    <button
                      type="button"
                      onClick={() => setSelectedDocIds([])}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
                        selectedDocIds.length === 0
                          ? "bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                          : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span>All ready documents ({readyDocuments.length})</span>
                      {selectedDocIds.length === 0 && (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                  {readyDocuments.map((doc) => {
                    const active = selectedDocIds.includes(doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => toggleDocumentScope(doc.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs ${
                          active
                            ? "bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                            : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText
                            className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400"
                            aria-hidden="true"
                          />
                          <span className="truncate">{doc.original_name}</span>
                          <span className="shrink-0 text-[10px] text-slate-400 dark:text-slate-500">
                            {formatFileSize(doc.file_size)}
                          </span>
                        </div>
                        {active && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {selectedDocIds.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {selectedDocIds.map((id) => {
                const doc = readyDocuments.find((d) => d.id === id);
                if (!doc) return null;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800"
                  >
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    <span className="max-w-[160px] truncate">
                      {doc.original_name}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleDocumentScope(id)}
                      className="rounded-full p-0.5 hover:bg-indigo-100 dark:hover:bg-indigo-900"
                      aria-label={`Remove ${doc.original_name} from scope`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          {isUploading && (
            <div className="mb-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2 dark:border-indigo-900/60 dark:bg-indigo-950/40">
              <div className="flex items-center justify-between text-xs text-indigo-700 dark:text-indigo-300">
                <span className="flex items-center gap-1.5 font-medium">
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  {uploadProgress < 100
                    ? `Uploading files... ${uploadProgress}%`
                    : "Indexing text & generating Gemini embeddings..."}
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-950">
                <div
                  className="h-full bg-indigo-600 transition-all duration-200 dark:bg-indigo-400"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <form
            onSubmit={handleSend}
            className="rounded-3xl border border-slate-200/90 bg-slate-50/90 px-3.5 py-2.5 shadow-sm transition-all focus-within:border-indigo-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-100 sm:px-4 sm:py-3 dark:border-slate-800 dark:bg-slate-900/90 dark:focus-within:border-indigo-500/60 dark:focus-within:bg-slate-900 dark:focus-within:ring-indigo-500/20"
          >
            <label htmlFor="chat-question-input" className="sr-only">
              Ask ViralLens
            </label>
            <textarea
              ref={textareaRef}
              id="chat-question-input"
              rows={1}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              disabled={!canChat || isSending}
              placeholder={
                isLoadingMeta
                  ? "Loading your documents..."
                  : !hasReadyDocuments || needsDocumentForNewChat
                    ? "Upload a document first to start chatting..."
                    : "Ask ViralLens about your documents..."
              }
              className="max-h-40 min-h-[28px] w-full resize-none bg-transparent text-base text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm dark:text-slate-100 dark:placeholder:text-slate-500"
            />

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ACCEPT_FILE_ATTRIBUTE}
                  disabled={isUploading}
                  onChange={(e) => handleInlineUpload(e.target.files)}
                  className="sr-only"
                  aria-label="Attach files"
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                    !isLoadingMeta && (!hasReadyDocuments || needsDocumentForNewChat)
                      ? "bg-indigo-600 text-white shadow-xs hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
                      : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  }`}
                  title="Attach PDF, Word, Excel, text, or image files (max 5)"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Attach</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSourcesMenu((v) => !v)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
                    selectedDocIds.length > 0
                      ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                      : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {selectedDocIds.length > 0
                      ? `Sources (${selectedDocIds.length})`
                      : "All sources"}
                  </span>
                </button>
              </div>

              {isSending ? (
                <button
                  type="button"
                  onClick={() => stopGenerating({ restoreToComposer: true })}
                  aria-label="Stop generating"
                  title="Stop generating"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm transition-all hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canChat || !question.trim() || isUploading}
                  aria-label="Send question"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/20 transition-all hover:from-indigo-700 hover:to-violet-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:bg-none disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </form>

          <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
            ViralLens prioritizes your uploaded files and adds general AI
            knowledge when needed.
          </p>
        </div>
      </div>
    </div>
  );
}
