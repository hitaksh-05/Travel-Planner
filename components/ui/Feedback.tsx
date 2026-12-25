import { AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { errorText } from '@/lib/client/errorText';
import type { Loaded } from '@/lib/client/queries';
import { Button } from './Button';

/** Instead of content that is on its way. */
export function Loading({ label }: { label?: string }) {
  const t = useTranslations('ui');
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-12 text-sm text-[var(--text-muted)]">
      <span aria-hidden className="spinner" />
      {label ?? t('loading')}
    </div>
  );
}

/** Instead of content that could not be loaded. */
export function LoadError({ error, retry }: { error: unknown; retry(): void }) {
  const t = useTranslations('ui');
  return (
    <div role="alert" className="panel text-center space-y-4 py-10">
      <p className="font-display text-xl font-bold">{t('loadFailed')}</p>
      <p className="text-sm text-[var(--text-secondary)]">{errorText(error)}</p>
      <Button variant="dark" onClick={retry}>
        {t('retry')}
      </Button>
    </div>
  );
}

/**
 * What became of a request: its data, or that it is loading or has failed. Data
 * from before a change of filters is faded.
 */
export function WhenLoaded<T>({
  of: { data, error, retry, updating },
  children,
}: {
  of: Pick<Loaded<T>, 'data' | 'error' | 'retry'> & { updating?: boolean };
  children(data: T): ReactNode;
}) {
  if (data === undefined) return error ? <LoadError error={error} retry={retry} /> : <Loading />;
  if (updating === undefined) return children(data);
  return (
    <div aria-busy={updating} className={`transition-opacity ${updating ? 'opacity-60' : ''}`}>
      {children(data)}
    </div>
  );
}

/** Instead of an empty list. `children` say or offer what to do next. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-3xl p-8 sm:p-14 text-center border-2 border-dashed border-[var(--border)] space-y-4">
      <p className="font-display text-2xl">{title}</p>
      {children && <div className="text-sm text-[var(--text-muted)] space-y-4">{children}</div>}
    </div>
  );
}

/** What is wrong with a whole form. Renders nothing without text. */
export function FormError({ children }: { children: string | null }) {
  return (
    children && (
      <p role="alert" className="form-error">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
        <span>{children}</span>
      </p>
    )
  );
}
