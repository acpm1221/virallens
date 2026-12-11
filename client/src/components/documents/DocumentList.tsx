"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  FileText,
  MessageSquare,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { DocumentItem, DocumentStatus } from "@/types/document.types";
import { formatDate, formatFileSize } from "@/utils/formatters";

interface DocumentListProps {
  documents: DocumentItem[];
  isLoading: boolean;
  error: string | null;
  onRetryFetch: () => void;
  onDelete: (id: string) => Promise<void>;
  onReprocess: (id: string) => Promise<void>;
}

const STATUS_CONFIG: Record<
  DocumentStatus,
  { label: string; variant: "success" | "warning" | "danger" }
> = {
  completed: { label: "Ready", variant: "success" },
  processing: { label: "Processing", variant: "warning" },
  failed: { label: "Failed", variant: "danger" },
};

export function DocumentList({
  documents,
  isLoading,
  error,
  onRetryFetch,
  onDelete,
  onReprocess,
}: DocumentListProps) {
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reprocessingId, setReprocessingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setActionError(null);
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete document."
      );
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleReprocess = async (id: string) => {
    if (reprocessingId) return;
    setReprocessingId(id);
    setActionError(null);
    try {
      await onReprocess(id);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to reprocess document."
      );
    } finally {
      setReprocessingId(null);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Your Documents
          </h2>
          <p className="text-xs text-slate-500">
            Only documents with status &ldquo;Ready&rdquo; are indexed for AI
            search and chat.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500">
          {documents.length} total
        </span>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          {actionError}
        </div>
      )}

      {isLoading ? (
        <div className="mt-4 space-y-3" aria-label="Loading documents">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-14 animate-pulse rounded-lg bg-slate-100"
            />
          ))}
        </div>
      ) : error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p>{error}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={onRetryFetch}
          >
            Try Again
          </Button>
        </div>
      ) : documents.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
          <FileText
            className="mx-auto h-8 w-8 text-slate-400"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-medium text-slate-800">
            No documents uploaded yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Upload a PDF, Word doc, spreadsheet, or image above to get started.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium uppercase tracking-wider text-slate-500">
                <th className="pb-3 pr-4">File</th>
                <th className="pb-3 pr-4">Size</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3 pr-4">Uploaded</th>
                <th className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => {
                const statusInfo = STATUS_CONFIG[doc.status] ?? {
                  label: doc.status,
                  variant: "neutral" as const,
                };

                return (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <FileText
                          className="h-4 w-4 shrink-0 text-indigo-600"
                          aria-hidden="true"
                        />
                        <span
                          className="max-w-[240px] truncate font-medium text-slate-900"
                          title={doc.original_name}
                        >
                          {doc.original_name}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-slate-600">
                      {formatFileSize(doc.file_size)}
                    </td>
                    <td className="py-3.5 pr-4">
                      <Badge variant={statusInfo.variant}>
                        {statusInfo.label}
                      </Badge>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-500">
                      {formatDate(doc.created_at)}
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {doc.status === "completed" && (
                          <Link
                            href={`/chat?documentId=${encodeURIComponent(doc.id)}`}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-indigo-700"
                          >
                            <MessageSquare
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Chat
                          </Link>
                        )}
                        {doc.status === "failed" && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            isLoading={reprocessingId === doc.id}
                            onClick={() => handleReprocess(doc.id)}
                          >
                            <RefreshCw
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Retry
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(doc)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Delete ${doc.original_name}`}
                          title="Delete document"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete document?"
        description={
          deleteTarget
            ? `This will permanently delete "${deleteTarget.original_name}" and all of its indexed vector chunks.`
            : ""
        }
        confirmLabel="Delete Document"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
