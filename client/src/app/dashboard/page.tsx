"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/dashboard/AppShell";
import { DocumentList } from "@/components/documents/DocumentList";
import { ApiError } from "@/lib/api-client";
import { documentService } from "@/services/document.service";
import { DocumentItem } from "@/types/document.types";

export default function DashboardPage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDocuments = useCallback(async () => {
    setError(null);
    try {
      const list = await documentService.listDocuments();
      setDocuments(list);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load your documents."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    documentService
      .listDocuments()
      .then((list) => {
        if (active) {
          setDocuments(list);
          setError(null);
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
          setIsLoading(false);
        }
      });

    const handleConversationDeleted = () => {
      void fetchDocuments();
    };
    window.addEventListener(
      "virallens:conversation-deleted",
      handleConversationDeleted
    );

    return () => {
      active = false;
      window.removeEventListener(
        "virallens:conversation-deleted",
        handleConversationDeleted
      );
    };
  }, [fetchDocuments]);

  const handleDeleteDocument = async (id: string) => {
    await documentService.deleteDocument(id);
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
  };

  const handleReprocessDocument = async (id: string) => {
    await documentService.reprocessDocument(id);
    await fetchDocuments();
  };

  return (
    <AuthGuard mode="protected">
      <AppShell>
        <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
                Document Workspace
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Manage your uploaded files, track indexing status, and launch
                grounded AI conversations. Upload new files directly from Chat.
              </p>
            </div>
          </div>

          <DocumentList
            documents={documents}
            isLoading={isLoading}
            error={error}
            onRetryFetch={fetchDocuments}
            onDelete={handleDeleteDocument}
            onReprocess={handleReprocessDocument}
          />
        </div>
      </AppShell>
    </AuthGuard>
  );
}
