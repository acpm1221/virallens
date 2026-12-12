"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageSquareText,
  Quote,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";

const STEPS = [
  {
    icon: UploadCloud,
    badge: "Step 01",
    title: "Drop any document",
    description:
      "Upload PDFs, Word docs, Excel sheets, CSV/JSON, or images up to 10 MB each. Content and visual text are extracted automatically.",
  },
  {
    icon: Sparkles,
    badge: "Step 02",
    title: "768-D vector indexing",
    description:
      "Smart paragraph-aware chunking and Google Gemini embeddings stored securely in Neon PostgreSQL with pgvector HNSW search.",
  },
  {
    icon: Quote,
    badge: "Step 03",
    title: "Verify every answer",
    description:
      "Ask natural follow-ups and receive concise answers grounded strictly in your files—never guessed—with exact page citations.",
  },
];

const SUPPORTED_FORMATS = [
  { label: "PDF", icon: FileText },
  { label: "DOCX", icon: FileText },
  { label: "XLSX / CSV", icon: FileSpreadsheet },
  { label: "PNG / JPG / WEBP", icon: ImageIcon },
  { label: "TXT / MD / JSON", icon: FileText },
];

export default function LandingPage() {
  const { user, isLoading } = useAuth();

  return (
    <div className="bg-aurora flex min-h-[100dvh] flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandLogo href="/" />
          <nav className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            {!isLoading && user ? (
              <Link
                href="/chat"
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-sm font-medium text-white shadow-sm shadow-indigo-500/20 transition-all hover:from-indigo-700 hover:to-violet-700"
              >
                Open Chat
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-xl px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  Login
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-sm font-medium text-white shadow-sm shadow-indigo-500/20 transition-all hover:from-indigo-700 hover:to-violet-700"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="bg-grid-slate flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-indigo-700 shadow-2xs backdrop-blur dark:border-indigo-500/30 dark:bg-slate-900/90 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Gemini RAG + pgvector Semantic Workspace</span>
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-slate-950 sm:text-6xl sm:leading-[1.08] dark:text-white">
              Chat with your{" "}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 bg-clip-text text-transparent dark:from-indigo-400 dark:via-violet-400 dark:to-sky-400">
                documents.
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              Turn PDFs, spreadsheets, Word files, and images into an
              intelligent workspace. Ask natural questions and verify every
              answer with exact source and page citations.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href={user ? "/chat" : "/signup"}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-7 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition-all hover:from-indigo-700 hover:to-violet-700 sm:w-auto"
              >
                {user ? "Open Workspace" : "Get Started Free"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={user ? "/dashboard" : "/login"}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white/95 px-7 text-sm font-semibold text-slate-700 shadow-xs backdrop-blur transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-950 sm:w-auto dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {user ? "Manage Documents" : "Sign in"}
              </Link>
            </div>

            {/* Supported Formats Strip */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              {SUPPORTED_FORMATS.map((fmt) => {
                const Icon = fmt.icon;
                return (
                  <span
                    key={fmt.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/85 px-3 py-1 text-xs font-medium text-slate-600 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300"
                  >
                    <Icon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    {fmt.label}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Interactive-style Product Preview Card */}
          <div className="mx-auto mt-12 max-w-4xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-xl shadow-slate-900/5 backdrop-blur sm:mt-16 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-black/30">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  ViralLens RAG Assistant
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Private Workspace
              </span>
            </div>

            <div className="space-y-4 p-4 sm:p-6">
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm text-white shadow-xs">
                  What is the refund &amp; cancellation window in our policy?
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-400 dark:ring-indigo-800/70">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    Customers can request a full cancellation and refund within{" "}
                    <strong className="font-semibold text-slate-950 dark:text-white">
                      30 calendar days
                    </strong>{" "}
                    of activation, with refunds processed back to the original
                    payment method within 5–7 business days.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2.5 text-xs dark:border-slate-800">
                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                      <BookOpen className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      Sources:
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <FileText className="h-3 w-3 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      company-policy.pdf
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        Page 4
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Step Feature Bento Grid */}
          <div className="mt-14 grid gap-5 sm:mt-20 sm:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="group rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-xs transition-all hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-indigo-500/40"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 transition-colors group-hover:bg-indigo-600 group-hover:text-white dark:bg-indigo-950/70 dark:text-indigo-400 dark:ring-indigo-800/70">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {step.badge}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {step.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Trust Banner */}
          <div className="mt-8 rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-xs sm:mt-12 sm:p-8 dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  Strict user isolation &amp; verifiable citations
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Every document workspace is scoped exclusively to your account
                  with HttpOnly sessions and parameterized pgvector queries.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 self-start rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-700 md:self-auto dark:bg-slate-800 dark:text-slate-300">
                <MessageSquareText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                Multi-turn memory • Zero hallucinations
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/90 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-400">
        ViralLens — Next-Generation Document Intelligence
      </footer>
    </div>
  );
}
