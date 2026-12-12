"use client";

import React, { useRef, useState } from "react";
import {
  CheckCircle2,
  FileText,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api-client";
import { documentService } from "@/services/document.service";
import { UploadDocumentsResponse } from "@/types/document.types";
import {
  ACCEPT_FILE_ATTRIBUTE,
  formatFileSize,
  MAX_UPLOAD_FILES,
  validateUploadFiles,
} from "@/utils/formatters";

interface DocumentUploadProps {
  onUploadSuccess: () => Promise<void> | void;
}

export function DocumentUpload({ onUploadSuccess }: DocumentUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadResult, setUploadResult] =
    useState<UploadDocumentsResponse | null>(null);

  const handleSelectFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;

    const nextFiles = Array.from(incoming);
    const validationError = validateUploadFiles(nextFiles);
    setUploadResult(null);

    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setErrorMsg(null);
    setSelectedFiles(nextFiles);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    handleSelectFiles(event.dataTransfer.files);
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
    setErrorMsg(null);
  };

  const handleUpload = async () => {
    if (isUploading) return;

    const validationError = validateUploadFiles(selectedFiles);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setErrorMsg(null);
    setUploadResult(null);
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const response = await documentService.uploadDocuments(
        selectedFiles,
        (percent) => setUploadProgress(percent)
      );
      setUploadResult(response);
      setSelectedFiles([]);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
      await onUploadSuccess();
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMsg(error.message);
      } else {
        setErrorMsg("Failed to upload files. Please try again.");
      }
      await onUploadSuccess();
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Upload Documents
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Supports PDF, DOCX, XLSX/XLS, TXT, MD, CSV, JSON, PNG, JPG, WEBP
            (max {MAX_UPLOAD_FILES} files, 10 MB each).
          </p>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`mt-4 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-all ${
          isDragging
            ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30"
            : "border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-950/50 dark:hover:border-indigo-500/50 dark:hover:bg-slate-950/80"
        }`}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 ring-1 ring-indigo-100 dark:from-indigo-950/70 dark:to-violet-950/70 dark:text-indigo-400 dark:ring-indigo-800/70">
          <UploadCloud className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Drag &amp; drop files here
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          or tap below to select up to {MAX_UPLOAD_FILES} files
        </p>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_FILE_ATTRIBUTE}
          disabled={isUploading}
          onChange={(e) => handleSelectFiles(e.target.files)}
          className="sr-only"
          id="document-file-input"
        />

        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-4"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
        >
          Choose Files
        </Button>
      </div>

      {selectedFiles.length > 0 && (
        <div className="mt-4 space-y-3">
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {selectedFiles.map((file, idx) => (
              <li
                key={`${file.name}-${idx}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText
                    className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                    {file.name}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                    {formatFileSize(file.size)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => removeSelectedFile(idx)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>

          {isUploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>
                  {uploadProgress < 100
                    ? `Uploading files... ${uploadProgress}%`
                    : "Extracting text, chunking & generating Gemini embeddings..."}
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-indigo-600 to-violet-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleUpload}
              isLoading={isUploading}
              className="w-full sm:w-auto"
            >
              {isUploading
                ? "Processing..."
                : `Upload ${selectedFiles.length} File${selectedFiles.length > 1 ? "s" : ""}`}
            </Button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {uploadResult && (
        <div className="mt-4 space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{uploadResult.message}</span>
          </div>
          {uploadResult.failed.length > 0 && (
            <ul className="list-disc space-y-1 pl-6 text-xs text-rose-700 dark:text-rose-300">
              {uploadResult.failed.map((item, index) => (
                <li key={`${item.original_name}-${index}`}>
                  <strong>{item.original_name}:</strong> {item.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
