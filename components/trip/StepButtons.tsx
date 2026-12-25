import { ArrowDown, ArrowUp } from 'lucide-react';
import { useTranslations } from 'next-intl';

/** Moves something one place in its list. Null where there is no further place; the button keeps the focus then. */
export function StepButtons({ name, up, down }: { name: string; up: (() => void) | null; down: (() => void) | null }) {
  const t = useTranslations('trip.drag');
  const button = (label: string, press: (() => void) | null, Icon: typeof ArrowUp) => (
    <button
      type="button"
      aria-label={label}
      aria-disabled={press ? undefined : true}
      onClick={() => press?.()}
      className="icon-button !m-0 text-[var(--text-secondary)] aria-disabled:opacity-30 aria-disabled:cursor-default"
    >
      <Icon className="w-4 h-4" aria-hidden />
    </button>
  );
  return (
    <>
      {button(t('up', { name }), up, ArrowUp)}
      {button(t('down', { name }), down, ArrowDown)}
    </>
  );
}
