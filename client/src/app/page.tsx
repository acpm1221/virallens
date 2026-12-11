"use client";

import Link from "next/link";
import {
  ArrowRight,
  FileText,
  MessageSquareText,
  Quote,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useAuth } from "@/hooks/useAuth";

const STEPS = [
  {
    icon: UploadCloud,
    title: "1. Upload your documents",
    description:
      "Add PDFs, Word docs, spreadsheets, text files, or images up to 10 MB each. ViralLens extracts and cleans the content automatically.",
  },
  {
    icon: Sparkles,
    title: "2. Index with semantic vectors",
    description:
      "Text is split into overlapping chunks and converted into 768-dimensional Gemini embeddings stored securely in PostgreSQL pgvector.",
  },
  {
    icon: Quote,
    title: "3. Ask & verify with citations",
    description:
      "Ask natural-language questions and receive concise Gemini answers grounded strictly in your files, complete with document and page citations.",
  },
];

export default function LandingPage() {
  const { user, isLoading } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <nav className="flex items-center gap-3">
            {!isLoading && user ? (
              <Link
                href="/chat"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
              >
                Open Chat
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  Login
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1 text-xs font-medium text-indigo-700">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Private RAG Document Workspace
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Chat with your documents.
            </h1>

            <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
              ViralLens turns your PDFs, docs, spreadsheets, and images into a
              searchable knowledge base. Ask questions in plain language and get
              accurate AI answers backed by verifiable source citations.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href={user ? "/chat" : "/signup"}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 sm:w-auto"
              >
                {user ? "Open Chat" : "Get Started"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={user ? "/dashboard" : "/login"}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-6 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900 sm:w-auto"
              >
                {user ? "Manage Documents" : "Login"}
              </Link>
            </div>
          </div>

          <div className="mt-16 grid gap-6 sm:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
                >
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {step.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-12 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <FileText className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  Built for grounded, citation-backed answers
                </div>
                <p className="text-sm text-slate-600">
                  Every user workspace is strictly isolated. Answers are
                  generated solely from your own indexed document chunks.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <MessageSquareText className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                Multi-turn follow-ups • Page-level citations
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        ViralLens — RAG Document Chatbot
      </footer>
    </div>
  );
}
