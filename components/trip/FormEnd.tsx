import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';

/** What is wrong with a form, and its two buttons. */
export function FormEnd({ busy, error, action, onCancel }: { busy: boolean; error: string | null; action?: string; onCancel?(): void }) {
  const t = useTranslations('common');
  return (
    <>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={busy}>
          {busy ? t('saving') : (action ?? t('save'))}
        </Button>
        {onCancel && (
          <Button variant="outline" onClick={onCancel} busy={busy}>
            {t('cancel')}
          </Button>
        )}
      </div>
    </>
  );
}
