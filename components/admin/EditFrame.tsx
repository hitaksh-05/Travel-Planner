'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';

interface EditFrameProps {
  title: string;
  form: { onSubmit(event: FormEvent<HTMLFormElement>): void; busy: boolean; error: string | null };
  onClose(): void;
  children: ReactNode;
}

/** A form that takes the place of the list it was opened from. */
export function EditFrame({ title, form: { onSubmit, busy, error }, onClose, children }: EditFrameProps) {
  const t = useTranslations('common');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="panel !rounded-3xl !p-5 sm:!p-8 space-y-6">
      <h2 ref={heading} tabIndex={-1} className="font-display text-2xl font-bold break-words outline-none text-[var(--deep-forest)]">
        {title}
      </h2>
      <form onSubmit={onSubmit} className="space-y-6">
        {children}
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" busy={busy}>
            {busy ? t('saving') : t('save')}
          </Button>
          <Button variant="outline" busy={busy} onClick={onClose}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </section>
  );
}

interface AreaFieldProps {
  label: string;
  name: string;
  hint?: string;
  error?: string;
  rows?: number;
  defaultValue?: string;
}

export function AreaField({ label, hint, error, ...area }: AreaFieldProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(props) => <textarea rows={3} dir="auto" {...area} {...props} />}
    </Field>
  );
}
