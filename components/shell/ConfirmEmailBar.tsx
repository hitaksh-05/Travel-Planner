'use client';

import { useMutation } from '@tanstack/react-query';
import { MailWarning } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { useStatus } from '@/components/ui/Status';
import { api } from '@/lib/client/api';
import { errorText } from '@/lib/client/errorText';
import { currentPage } from '@/lib/client/navigate';
import { useMe } from '@/lib/client/queries';
import { safeReturnTo } from '@/lib/domain/returnTo';

/** Reminds people whose address is not confirmed yet. Everyone else sees nothing. */
export function ConfirmEmailBar() {
  const t = useTranslations('confirmBar');
  const { me } = useMe();
  const showStatus = useStatus();
  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      api('POST', '/api/auth/send-verification-email', { returnTo: safeReturnTo(currentPage()) ?? undefined }),
    onSuccess: () => showStatus(t('sent', { email: me?.email ?? '' })),
    onError: (error) => showStatus(errorText(error), 'error'),
  });

  if (!me || me.emailConfirmed) return null;
  return (
    <div className="border-y border-[var(--border)] bg-[var(--sand-light)] text-[var(--deep-forest)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center gap-3 text-sm">
        <p className="flex-1 min-w-0 flex gap-2 break-words">
          <MailWarning className="w-5 h-5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{t('text', { email: me.email })}</span>
        </p>
        <Button variant="outline" busy={isPending} onClick={() => mutate()}>
          {isPending ? t('sending') : t('send')}
        </Button>
      </div>
    </div>
  );
}
