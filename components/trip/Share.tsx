import { ExternalLink, EyeOff, Eye } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { Panel } from '@/components/ui/Panel';
import { publish, unpublish } from '@/lib/client/tripEdits';
import { CopyLink } from './CopyLink';
import type { TabProps } from './TripPage';

/** Opens the trip to anyone with its link, and closes it again. Only its owner can. */
export function Share({ me, trip, edit }: TabProps) {
  const t = useTranslations('trip.share');
  const [asking, setAsking] = useState<'publish' | 'unpublish' | null>(null);
  const close = () => setAsking(null);
  const { isPublic, shareKey } = trip;
  const isOwner = trip.role === 'owner';
  const link = `${window.location.origin}/shared/${encodeURIComponent(shareKey ?? '')}`;
  return (
    <div className="space-y-8">
      <Panel title={t('title')}>
        {isPublic && shareKey ? (
          <>
            <p className="text-sm text-[var(--text-secondary)]">{t('public')}</p>
            <CopyLink label={t('link')} link={link}>
              {/* Not a `Link`: loading it ahead would count as a visit. */}
              <a href={link} target="_blank" className={buttonClass('outline')}>
                <ExternalLink className="w-4 h-4" aria-hidden /> {t('open')}
              </a>
            </CopyLink>
            {isOwner && (
              <Button variant="outline" onClick={() => setAsking('unpublish')}>
                <EyeOff className="w-4 h-4" aria-hidden /> {t('stop')}
              </Button>
            )}
          </>
        ) : !isOwner ? (
          <p className="text-sm text-[var(--text-secondary)]">{t('ownerOnly')}</p>
        ) : (
          <>
            <p className="text-sm text-[var(--text-secondary)]">{t('private')}</p>
            {me.emailConfirmed ? (
              <Button onClick={() => setAsking('publish')}>{t('start')}</Button>
            ) : (
              <p className="text-sm font-semibold text-[var(--deep-forest)]">{t('unconfirmed')}</p>
            )}
          </>
        )}
        <hr className="border-[var(--border-subtle)]" />
        <Visibility />
      </Panel>
      {asking === 'publish' && (
        <Confirm
          title={t('dialogTitle', { title: trip.title })}
          action={t('create')}
          busyText={t('create')}
          run={async () => void edit.run(publish())}
          onClose={close}
        >
          {/* The focus starts here, so that a small screen shows the text from its beginning. */}
          <p data-autofocus tabIndex={-1} className="outline-none">
            {t('anyone')}
          </p>
          <Visibility />
        </Confirm>
      )}
      {asking === 'unpublish' && (
        <Confirm title={t('stopTitle')} action={t('stop')} busyText={t('stop')} run={async () => void edit.run(unpublish())} onClose={close}>
          <p>{t('stopText')}</p>
        </Confirm>
      )}
    </div>
  );
}

const ITEMS = ['1', '2', '3', '4'] as const;

/** What others can and cannot see. */
function Visibility() {
  const t = useTranslations('trip.share');
  return (
    <div className="space-y-4 text-sm text-[var(--text-secondary)]">
      <div className="grid sm:grid-cols-2 gap-4">
        {(['seen', 'hidden'] as const).map((kind) => {
          const Icon = kind === 'seen' ? Eye : EyeOff;
          return (
            <div key={kind} className="space-y-2">
              <h3 className="flex items-center gap-2 font-semibold text-[var(--deep-forest)]">
                <Icon className="w-4 h-4" aria-hidden /> {t(kind)}
              </h3>
              <ul className="list-disc pl-5 space-y-1">
                {ITEMS.map((item) => (
                  <li key={item}>{t(`${kind}Items.${item}`)}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p>{t('total')}</p>
    </div>
  );
}
