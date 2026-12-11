"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUp,
  Check,
  FileText,
  Layers,
  Loader2,
  Paperclip,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { FormattedAnswer } from "@/components/chat/FormattedAnswer";
import { CitationList } from "@/components/citations/CitationList";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api-client";
import { chatService } from "@/services/chat.service";
import { documentService } from "@/services/document.service";
import { ChatMessage } from "@/types/chat.types";
import { DocumentItem } from "@/types/document.types";
import {
  ACCEPT_FILE_ATTRIBUTE,
  formatFileSize,
  MAX_UPLOAD_FILES,
  validateUploadFiles,
} from "@/utils/formatters";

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

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const msgCounterRef = useRef(0);

  const readyDocuments = documents.filter((doc) => doc.status === "completed");
  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";

  const loadConversationById = useCallback(async (conversationId: string) => {
    setError(null);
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
      setMessages([]);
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
        setMessages([]);
        setError(null);
      }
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

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isSending || isUploading) return;

    setError(null);
    setUploadNotice(null);
    setShowSourcesMenu(false);
    setIsSending(true);

    msgCounterRef.current += 1;
    const optimisticUserMsg: ChatMessage = {
      id: `temp-user-${msgCounterRef.current}`,
      role: "user",
      content: trimmed,
      citations: [],
      createdAt: "",
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setQuestion("");

    try {
      const res = await chatService.sendMessage({
        conversationId: activeConversationId,
        question: trimmed,
        documentIds: selectedDocIds,
      });

      setActiveConversationId(res.conversationId);

      msgCounterRef.current += 1;
      const assistantMsg: ChatMessage = {
        id: `assistant-${msgCounterRef.current}`,
        role: "assistant",
        content: res.answer,
        citations: res.citations,
        createdAt: "",
      };

      setMessages((prev) => [...prev, assistantMsg]);
      window.dispatchEvent(new Event("virallens:history-updated"));
    } catch (err) {
      setMessages((prev) =>
        prev.filter((item) => item.id !== optimisticUserMsg.id)
      );
      setQuestion(trimmed);
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to get an answer right now. Please try again."
      );
    } finally {
      setIsSending(false);
    }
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
      className="relative flex h-[calc(100vh-3.5rem)] flex-col bg-white lg:h-screen"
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
          <div className="rounded-2xl border-2 border-dashed border-indigo-500 bg-white px-8 py-6 text-center shadow-lg">
            <UploadCloud
              className="mx-auto h-8 w-8 text-indigo-600"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Drop up to {MAX_UPLOAD_FILES} files to add them to this chat
            </p>
            <p className="mt-1 text-xs text-slate-500">
              PDF, DOCX, Excel, TXT, MD, CSV, JSON, PNG, JPG, WEBP (max 10 MB)
            </p>
          </div>
        </div>
      )}

      {/* Minimal top utility bar */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            <Sparkles
              className="h-3.5 w-3.5 text-indigo-600"
              aria-hidden="true"
            />
            ViralLens RAG
          </span>
          <span className="text-xs text-slate-500">
            {selectedDocIds.length === 0
              ? `${readyDocuments.length} ready document${readyDocuments.length === 1 ? "" : "s"} in scope`
              : `Searching ${selectedDocIds.length} selected document${selectedDocIds.length === 1 ? "" : "s"}`}
          </span>
        </div>
      </div>

      {/* Scrollable Message Canvas */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl">
          {isLoadingHistory ? (
            <div className="flex items-center justify-center py-16 text-sm text-slate-500">
              <Loader2
                className="mr-2 h-4 w-4 animate-spin text-indigo-600"
                aria-hidden="true"
              />
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col justify-center py-8 sm:py-14">
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
                <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 bg-clip-text text-transparent">
                  Hello, {firstName}
                </span>
              </h1>
              <p className="mt-2 text-lg text-slate-500 sm:text-xl">
                What would you like to know from your documents?
              </p>

              {readyDocuments.length === 0 && !isLoadingMeta && (
                <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  <span>
                    Drop files anywhere or click the <strong>Attach</strong>{" "}
                    button below to upload your first document.
                  </span>
                  <Link
                    href="/dashboard"
                    className="text-xs font-medium text-indigo-600 hover:underline"
                  >
                    Manage Documents →
                  </Link>
                </div>
              )}

              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    disabled={isSending || isUploading}
                    onClick={() => submitQuestion(item.prompt)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-all hover:border-indigo-200 hover:bg-indigo-50/40 disabled:opacity-50"
                  >
                    <span className="text-sm font-medium text-slate-800 group-hover:text-indigo-700">
                      {item.title}
                    </span>
                    <span className="mt-2 text-xs leading-relaxed text-slate-500">
                      {item.prompt}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                if (isUser) {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl bg-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-900 sm:max-w-[75%]">
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-xs">
                      <FormattedAnswer content={msg.content} />
                      <CitationList citations={msg.citations} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {isSending && (
            <div className="mt-6 flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                <Sparkles
                  className="h-4 w-4 animate-pulse"
                  aria-hidden="true"
                />
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                <Loader2
                  className="h-4 w-4 animate-spin text-indigo-600"
                  aria-hidden="true"
                />
                Searching your documents &amp; thinking...
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {error}
            </div>
          )}

          {uploadNotice && (
            <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
              <span>{uploadNotice}</span>
              <button
                type="button"
                onClick={() => setUploadNotice(null)}
                className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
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
      <div className="bg-white px-4 pb-4 pt-2 sm:px-6">
        <div className="relative mx-auto max-w-3xl">
          {showSourcesMenu && (
            <div className="absolute bottom-full left-0 z-30 mb-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-3 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Select Sources to Search
                </span>
                <button
                  type="button"
                  onClick={() => setShowSourcesMenu(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close source selector"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {readyDocuments.length === 0 ? (
                <p className="py-2 text-xs text-slate-500">
                  No ready documents yet. Attach files using the paperclip
                  button.
                </p>
              ) : (
                <div className="max-h-52 space-y-1 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => setSelectedDocIds([])}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
                      selectedDocIds.length === 0
                        ? "bg-indigo-50 font-medium text-indigo-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span>All ready documents ({readyDocuments.length})</span>
                    {selectedDocIds.length === 0 && (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  {readyDocuments.map((doc) => {
                    const active = selectedDocIds.includes(doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => toggleDocumentScope(doc.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs ${
                          active
                            ? "bg-indigo-50 font-medium text-indigo-700"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText
                            className="h-3.5 w-3.5 shrink-0 text-indigo-600"
                            aria-hidden="true"
                          />
                          <span className="truncate">{doc.original_name}</span>
                          <span className="shrink-0 text-[10px] text-slate-400">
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
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200"
                  >
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    <span className="max-w-[160px] truncate">
                      {doc.original_name}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleDocumentScope(id)}
                      className="rounded-full p-0.5 hover:bg-indigo-100"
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
            <div className="mb-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2">
              <div className="flex items-center justify-between text-xs text-indigo-700">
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
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full bg-indigo-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <form
            onSubmit={handleSend}
            className="rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 shadow-sm transition-colors focus-within:border-indigo-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-100"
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
              disabled={isSending}
              placeholder="Ask ViralLens about your documents..."
              className="max-h-40 min-h-[28px] w-full resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
            />

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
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
                  className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50"
                  title="Attach PDF, Word, Excel, text, or image files (max 5)"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Attach</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSourcesMenu((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
                    selectedDocIds.length > 0
                      ? "bg-indigo-100 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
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

              <button
                type="submit"
                disabled={!question.trim() || isSending || isUploading}
                aria-label="Send question"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
              >
                {isSending ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </form>

          <p className="mt-2 text-center text-[11px] text-slate-400">
            Answers are grounded only in your uploaded files. Verify important
            details using the source citations.
          </p>
        </div>
      </div>
    </div>
  );
}
