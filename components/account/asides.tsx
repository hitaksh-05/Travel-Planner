import { CheckCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { AsideTitle } from './AccountPage';

const em = (text: ReactNode) => <em className="block text-[var(--soft-sand)]">{text}</em>;

export function LoginAside() {
  const t = useTranslations('account.aside');
  return (
    <>
      <AsideTitle>{t.rich('loginTitle', { em })}</AsideTitle>
      <p>{t('loginText')}</p>
    </>
  );
}

export function SignupAside() {
  const t = useTranslations('account.aside');
  return (
    <>
      <AsideTitle>{t.rich('signupTitle', { em })}</AsideTitle>
      <p>{t('signupText')}</p>
      <ul className="space-y-2 pt-4 text-sm">
        {(['route', 'days', 'budget', 'share'] as const).map((point) => (
          <li key={point} className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--terracotta-on-dark)]" aria-hidden />
            {t(`points.${point}`)}
          </li>
        ))}
      </ul>
    </>
  );
}
