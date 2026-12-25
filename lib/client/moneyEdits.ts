import { createTranslator } from 'next-intl';
import type { ExpenseView } from '@/lib/domain/types';
import budget from '@/messages/en.budget.json';
import en from '@/messages/en.json';
import type { TripEdit } from './editQueue';
import { formatMoney } from './format';

// Changes to a trip's money. The budget itself follows with the server's answer.

const t = createTranslator({ locale: 'en', messages: en, namespace: 'tripEdit' });

export interface ExpenseBody extends Omit<ExpenseView, 'id'> {
  /** Whether it takes the place of the rough estimate of its category. */
  replaceEstimate?: boolean;
}

/** `currency` is the one that the amount was typed in. */
export function addExpense(body: ExpenseBody, currency: string): TripEdit {
  const text = t('addExpense', { name: body.title, amount: formatMoney(body.amountMinor, currency) });
  return { method: 'POST', path: '/expenses', body: { ...body }, text, currency };
}

export function changeExpense({ id, title }: ExpenseView, changes: Partial<ExpenseBody>, currency: string): TripEdit {
  return {
    method: 'PATCH',
    path: `/expenses/${id}`,
    body: { ...changes },
    text: t('changeExpense', { name: title }),
    typed: [
      ...(changes.title === undefined ? [] : [changes.title]),
      ...(changes.amountMinor === undefined ? [] : [formatMoney(changes.amountMinor, currency)]),
    ],
    currency,
  };
}

export function removeExpense({ id, title }: ExpenseView): TripEdit {
  return {
    method: 'DELETE',
    path: `/expenses/${id}`,
    body: {},
    text: t('removeExpense', { name: title }),
    preview: (trip) => ({ ...trip, expenses: trip.expenses.filter((each) => each.id !== id) }),
  };
}

export function setEstimate(category: 'accommodation' | 'food', on: boolean): TripEdit {
  const flag = category === 'food' ? 'estimateFood' : 'estimateAccommodation';
  return {
    method: 'PATCH',
    path: '/estimates',
    body: { [category]: on },
    text: t(on ? 'estimateOn' : 'estimateOff', { category: budget.trip.budget.categories[category] }),
    preview: (trip) => ({ ...trip, [flag]: on }),
  };
}

export function changeCurrency(currency: string): TripEdit {
  return { method: 'POST', path: '/currency', body: { currency }, text: t('currency', { currency }) };
}
