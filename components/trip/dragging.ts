import {
  KeyboardSensor, PointerSensor, useSensor, useSensors, type Active, type DndContextProps, type Over,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

/** One item of a list that can be dragged: `row` is for its element, `handle` for the `DragHandle` in it. */
export function useDragRow(id: string, disabled = false) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id, disabled });
  return {
    row: { ref: setNodeRef, style: { transform: CSS.Translate.toString(transform), transition } },
    handle: { ref: setActivatorNodeRef, ...attributes, ...listeners },
    isDragging,
  };
}

/**
 * For every `DndContext`: dragging starts on a handle, with a pointer, a finger or
 * the keyboard, and is read out in our own words. `nameOf` puts an id into words.
 */
export function useDragging(nameOf: (id: string) => string): Pick<DndContextProps, 'sensors' | 'accessibility'> {
  const t = useTranslations('trip.drag');
  const sensors = useSensors(
    // A press that hardly moves is no drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const hasMoved = useRef(false);
  const names = ({ active, over }: { active: Active; over?: Over | null }) => ({
    name: nameOf(String(active.id)),
    over: over ? nameOf(String(over.id)) : '',
  });
  return {
    sensors,
    accessibility: {
      screenReaderInstructions: { draggable: t('help') },
      announcements: {
        onDragStart: (event) => {
          hasMoved.current = false;
          return t('start', names(event));
        },
        onDragOver: (event) => {
          // At first it is over itself. Saying so would cut off that it was picked up.
          if (!event.over || (event.over.id === event.active.id && !hasMoved.current)) return undefined;
          hasMoved.current = true;
          return t('over', names(event));
        },
        onDragEnd: (event) => (event.over ? t('end', names(event)) : t('cancel', names(event))),
        onDragCancel: (event) => t('cancel', names(event)),
      },
    },
  };
}
