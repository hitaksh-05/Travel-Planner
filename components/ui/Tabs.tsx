import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';

export interface Tab {
  href: string;
  label: string;
  icon?: LucideIcon;
  current: boolean;
}

/** Parts of a page, each with an address of its own. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap border-b border-[var(--border-subtle)]">
      {tabs.map(({ href, label, icon: Icon, current }) => (
        <Link
          key={href}
          href={href}
          aria-current={current ? 'page' : undefined}
          className="flex items-center gap-1.5 px-3 sm:px-5 py-3 text-sm border-b-2 border-transparent text-[var(--text-muted)] hover:text-[var(--deep-forest)] aria-[current=page]:border-[var(--terracotta)] aria-[current=page]:font-semibold aria-[current=page]:text-[var(--deep-forest)]"
        >
          {Icon && <Icon className="w-4 h-4" aria-hidden />}
          {label}
        </Link>
      ))}
    </nav>
  );
}
