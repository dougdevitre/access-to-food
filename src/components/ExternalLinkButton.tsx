import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';

/** A link to another organization's website. Says that it opens a new tab. */
export default function ExternalLinkButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-11 items-center gap-2 py-1 font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-900"
    >
      <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{children}<span className="sr-only"> (opens in a new tab)</span></span>
    </a>
  );
}
