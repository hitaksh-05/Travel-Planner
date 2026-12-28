import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';

/** A link to pass on. `children` go beside the button that copies it. */
export function CopyLink({
  label,
  link,
  texts = 'trip.share',
  children,
}: {
  label: string;
  link: string;
  /** Where the words of the button and of its outcome are, for a page without those of trips. */
  texts?: 'trip.share' | 'profile.friends';
  children?: ReactNode;
}) {
  const t = useTranslations(texts);
  const [result, setResult] = useState<'copied' | 'copyFailed' | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const copy = async () => {
    setResult(null);
    try {
      await navigator.clipboard.writeText(link);
      setResult('copied');
    } catch {
      // Refused by the browser, or not there on an address without https.
      place.current?.querySelector('input')?.select();
      setResult('copyFailed');
    }
  };
  return (
    <div ref={place} className="space-y-3">
      <TextField label={label} readOnly value={link} onFocus={(event) => event.target.select()} />
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void copy()}>
          <Copy className="w-4 h-4" aria-hidden /> {t('copy')}
        </Button>
        {children}
      </div>
      <p role="status" className="flex items-center gap-1.5 min-h-6 text-sm text-[var(--night)]">
        {result === 'copied' && <Check className="w-4 h-4" aria-hidden />}
        {result && t(result)}
      </p>
    </div>
  );
}
