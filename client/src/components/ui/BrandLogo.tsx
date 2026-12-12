import Link from "next/link";
import { Sparkles } from "lucide-react";

interface BrandLogoProps {
  href?: string;
}

export function BrandLogo({ href = "/" }: BrandLogoProps) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2.5 rounded-lg font-semibold tracking-tight text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:text-slate-100"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 text-white shadow-sm shadow-indigo-500/25 ring-1 ring-white/30 transition-transform duration-200 group-hover:scale-105">
        <Sparkles className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="text-lg font-bold tracking-tight">
        Viral<span className="text-indigo-600 dark:text-indigo-400">Lens</span>
      </span>
    </Link>
  );
}
