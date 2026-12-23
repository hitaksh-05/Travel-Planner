import { GripVertical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { useDragRow } from './dragging';

/** Starts a drag. It takes over touches, so that dragging does not scroll the page. */
export function DragHandle({ name, handle }: { name: string; handle: ReturnType<typeof useDragRow>['handle'] }) {
  const t = useTranslations('trip.drag');
  return (
    <button
      type="button"
      {...handle}
      aria-roledescription={t('role')}
      aria-label={t('handle', { name })}
      className="icon-button touch-none !cursor-grab active:!cursor-grabbing text-[var(--text-muted)]"
    >
      <GripVertical className="w-5 h-5" aria-hidden />
    </button>
  );
}
