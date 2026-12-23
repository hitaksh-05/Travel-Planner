import { useId, type ReactNode } from 'react';

/** A white box with a heading that names it. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="panel !rounded-3xl !p-5 sm:!p-8 space-y-5">
      <h2 id={id} className="font-display text-2xl font-bold break-words text-[var(--deep-forest)]">
        {title}
      </h2>
      {children}
    </section>
  );
}
