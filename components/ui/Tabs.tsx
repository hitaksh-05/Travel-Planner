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
    <nav aria-label={label} className="tab-tray">
      {tabs.map(({ href, label, icon: Icon, current }) => (
        <Link
          key={href}
          href={href}
          aria-current={current ? 'page' : undefined}
          className="tab"
        >
          {Icon && <Icon className="w-4 h-4" aria-hidden />}
          {label}
        </Link>
      ))}
    </nav>
  );
}
