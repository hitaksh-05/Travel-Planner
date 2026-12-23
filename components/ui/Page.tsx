import type { ReactNode } from 'react';

/** The width and spacing of most pages. The frame around it already has `<main>`. */
export function Page({ narrow = false, children }: { narrow?: boolean; children: ReactNode }) {
  return (
    <div className={`${narrow ? 'max-w-4xl' : 'max-w-7xl'} mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10`}>{children}</div>
  );
}

/** The page's only `h1`. `children` stand beside it, such as a button. */
export function PageTitle({
  eyebrow,
  title,
  text,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight break-words text-[var(--deep-forest)]">
          {title}
        </h1>
        {text && <p className="mt-3 text-[var(--text-secondary)]">{text}</p>}
      </div>
      {children}
    </div>
  );
}

/** A heading with something beside it, usually a link to more. */
export function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <h2 className="font-display text-2xl font-bold text-[var(--deep-forest)]">{title}</h2>
      {children}
    </div>
  );
}

/** For links that lead on, with an arrow after the text. */
export const MORE_LINK = 'inline-flex items-center gap-1 py-1 text-sm font-semibold text-[var(--terracotta)] hover:underline';

/** A white card with a picture at the top. */
export const CARD = 'rounded-2xl overflow-hidden bg-white border border-[var(--border-subtle)]';
