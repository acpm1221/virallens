"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import ReactMarkdown, { Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Normalizes model outputs so literal escaped newlines or single-line fenced
 * code blocks render cleanly as structured Markdown.
 */
function normalizeMarkdown(raw: string): string {
  let text = raw.replace(/\r\n/g, "\n").trim();

  if (!text.includes("\n") && text.includes("\\n")) {
    text = text.replace(/\\n/g, "\n");
  } else if (text.includes("\\n")) {
    text = text
      .replace(/\\n\\n/g, "\n\n")
      .replace(/:\s*\\n/g, ":\n")
      .replace(/\\n(?=(?:#{1,6}\s|[-*]\s|\d+\.\s|```|>))/g, "\n");
  }

  // Ensure triple-backtick fences start on their own line and inline code fences expand cleanly.
  text = text
    .replace(/([^\n`])```([a-zA-Z0-9_-]*)/g, "$1\n```$2")
    .replace(
      /^```([a-zA-Z0-9_-]+)[ \t]+([^\n]+?)\s*```\s*$/gm,
      "```$1\n$2\n```"
    )
    .replace(/^```([a-zA-Z0-9_-]+)[ \t]+([^\n]+)/gm, "```$1\n$2");

  return text.trim();
}

function CodeBlock({
  language,
  code,
}: {
  language: string;
  code: string;
}) {
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-950 shadow-sm dark:border-slate-800">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-3.5 py-2 text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium lowercase text-slate-400">
          <Terminal className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          aria-label="Copy code"
          title="Copy code"
        >
          {copiedCode ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-6 text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="mt-5 mb-2.5 text-lg font-bold tracking-tight text-slate-950 first:mt-0 dark:text-white">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-5 mb-2 text-base font-semibold tracking-tight text-slate-950 first:mt-0 dark:text-white">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-4 mb-1.5 text-[15px] font-semibold text-slate-900 first:mt-0 dark:text-white">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-3 mb-1 text-sm font-semibold text-slate-900 first:mt-0 dark:text-slate-100">
      {children}
    </h4>
  ),
  p: ({ children }) => (
    <p className="my-2.5 text-[15px] leading-7 text-slate-800 first:mt-0 last:mb-0 dark:text-slate-200">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="my-2.5 list-disc space-y-1.5 pl-5 text-[15px] leading-7 text-slate-800 marker:text-slate-400 dark:text-slate-200 dark:marker:text-slate-500 [&>li>ul]:mt-1.5 [&>li>ul]:mb-1 [&>li>ol]:mt-1.5 [&>li>ol]:mb-1">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2.5 list-decimal space-y-2 pl-5 text-[15px] leading-7 text-slate-800 marker:font-medium marker:text-slate-500 dark:text-slate-200 dark:marker:text-slate-400 [&>li>ul]:mt-1.5 [&>li>ul]:mb-1 [&>li>ol]:mt-1.5 [&>li>ol]:mb-1">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-slate-950 dark:text-white">
      {children}
    </strong>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 rounded-r-lg border-l-3 border-indigo-500/70 bg-slate-50/90 py-2 pl-4 pr-3 text-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-4 border-slate-200 dark:border-slate-800" />,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-indigo-600 underline decoration-indigo-300 underline-offset-2 transition-colors hover:text-indigo-700 dark:text-indigo-400 dark:decoration-indigo-700 dark:hover:text-indigo-300"
    >
      {children}
    </a>
  ),
  table: ({ children }) => (
    <div className="my-3.5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
      <table className="w-full border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
      {children}
    </thead>
  ),
  tbody: ({ children }) => (
    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
      {children}
    </tbody>
  ),
  th: ({ children }) => (
    <th className="border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
      {children}
    </td>
  ),
  pre: ({ children }) => {
    if (
      React.isValidElement<{
        className?: string;
        children?: React.ReactNode;
      }>(children)
    ) {
      const className = children.props.className || "";
      const match = /language-([a-zA-Z0-9_-]+)/.exec(className);
      const rawCode = String(children.props.children ?? "").replace(/\n$/, "");
      return <CodeBlock language={match?.[1] || "code"} code={rawCode} />;
    }

    return (
      <pre className="my-3.5 overflow-x-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[13px] leading-6 text-slate-100">
        {children}
      </pre>
    );
  },
  code: ({ className, children }) => (
    <code
      className={`rounded-md border border-slate-200/70 bg-slate-100/90 px-1.5 py-0.5 font-mono text-[13px] text-indigo-700 dark:border-slate-700/70 dark:bg-slate-800/90 dark:text-indigo-300 ${className || ""}`}
    >
      {children}
    </code>
  ),
};

interface FormattedAnswerProps {
  content: string;
}

export function FormattedAnswer({ content }: FormattedAnswerProps) {
  const [copied, setCopied] = useState(false);

  const normalizedContent = useMemo(
    () => normalizeMarkdown(content),
    [content]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(normalizedContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
  };

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex justify-end">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50/80 px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Copy answer"
          title="Copy answer"
        >
          {copied ? (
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
      </div>

      <div className="min-w-0 break-words">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={markdownComponents}
        >
          {normalizedContent}
        </ReactMarkdown>
      </div>
    </div>
  );
}
