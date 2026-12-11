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
    <div className="mt-3 border-t border-slate-100 pt-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <BookOpen className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
        <span>Sources ({citations.length})</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {citations.map((citation) => (
          <div
            key={`${citation.documentId}-${citation.chunkId}`}
            data-document-id={citation.documentId}
            data-chunk-id={citation.chunkId}
            title={`Document ID: ${citation.documentId} | Chunk ID: ${citation.chunkId}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
          >
            <FileText
              className="h-3.5 w-3.5 shrink-0 text-indigo-600"
              aria-hidden="true"
            />
            <span className="max-w-[180px] truncate font-medium">
              {citation.documentName}
            </span>
            {citation.pageNumber !== null && (
              <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                Page {citation.pageNumber}
              </span>
            )}
            <span className="font-mono text-[10px] text-slate-400">
              #{citation.chunkId.slice(0, 6)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
