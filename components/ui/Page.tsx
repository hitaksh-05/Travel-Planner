import type { ReactNode } from 'react';
import { Sky } from './Sky';

/** The width and spacing of most pages. The frame around it already has `<main>`. */
export function Page({ narrow = false, children }: { narrow?: boolean; children: ReactNode }) {
  return (
    <div className={`${narrow ? 'max-w-4xl' : 'max-w-7xl'} mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10`}>{children}</div>
  );
}

/** The page's only `h1`, on a sky. `children` stand beside it, such as a button. `city` chooses the sky. */
export function PageTitle({
  eyebrow,
  title,
  text,
  city,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  text?: string;
  city?: string;
  children?: ReactNode;
}) {
  return (
    <Sky city={city}>
      <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
        <div className="min-w-0 max-w-3xl">
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <h1 className="sky-title">{title}</h1>
          {text && <p className="mt-3 max-w-xl font-medium">{text}</p>}
        </div>
        {children}
      </div>
    </Sky>
  );
}

/** A heading with something beside it, usually a link to more. */
export function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <h2 className="font-display text-2xl font-bold text-[var(--night)]">{title}</h2>
      {children}
    </div>
  );
}

/** For links that lead on, with an arrow after the text. */
export const MORE_LINK = 'inline-flex items-center gap-1 py-1 text-sm font-semibold text-[var(--rust)] hover:underline';

/** A white card with a picture at the top. It rises into place and lifts towards the pointer. */
export const CARD = 'photo-card rounded-2xl overflow-hidden bg-white border border-[var(--border-subtle)]';
