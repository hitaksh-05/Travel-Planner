import type { Category } from '@/lib/domain/budget';

/**
 * In the order of every list. The colours were chosen to stay apart, side by
 * side, for people who see colours differently. A name always stands beside them.
 */
export const CATEGORY_COLOURS = {
  accommodation: '#A35839',
  transport: '#2A78C8',
  food: '#D99A1C',
  activities: '#1F8A5F',
  misc: '#8A5CC4',
} satisfies Record<Category, string>;
export const CATEGORIES = Object.keys(CATEGORY_COLOURS) as Category[];
