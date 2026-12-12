import { BookOpen, FileText } from "lucide-react";
import { SourceCitation } from "@/types/chat.types";

interface CitationListProps {
  citations: SourceCitation[];
}

export function CitationList({ citations }: CitationListProps) {
  if (!citations || citations.length === 0) {
    return null;
  }

  return (
    <div className="mt-3.5 border-t border-slate-100 pt-3 dark:border-slate-800">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <BookOpen className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
        <span>Sources ({citations.length})</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {citations.map((citation) => (
          <div
            key={`${citation.documentId}-${citation.chunkId}`}
            data-document-id={citation.documentId}
            data-chunk-id={citation.chunkId}
            title={`Document ID: ${citation.documentId} | Chunk ID: ${citation.chunkId}`}
            className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/80 px-2.5 py-1.5 text-xs text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40 dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-200 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-950/30"
          >
            <FileText
              className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400"
              aria-hidden="true"
            />
            <span className="max-w-[140px] truncate font-medium sm:max-w-[200px]">
              {citation.documentName}
            </span>
            {citation.pageNumber !== null && (
              <span className="shrink-0 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-100 dark:bg-indigo-950 dark:text-indigo-300 dark:ring-indigo-800/70">
                Page {citation.pageNumber}
              </span>
            )}
            <span className="hidden font-mono text-[10px] text-slate-400 dark:text-slate-500 sm:inline">
              #{citation.chunkId.slice(0, 6)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
