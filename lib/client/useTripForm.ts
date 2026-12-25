import { useEffect, useEffectEvent, useRef } from 'react';
import type { Me, TripView } from '@/lib/domain/types';
import { ApiError } from './api';
import { changedFields } from './changedFields';
import type { Outcome, TripEdit, TripEditor } from './useTripEdit';
import { useTyped } from './useTyped';

/** The amount in a form was typed in this. The trip's own can change while the form is open. */
export interface InCurrency {
  currency: string;
}

export interface TripForm<T> {
  values: T & InCurrency;
  change(changes: Partial<T>): void;
  /** Of the amount. That of the trip while there is no amount. */
  currency: string;
  /** What to send: what differs between what the form started with and what is in it, both read by `read`. */
  changed<B extends object>(read: (values: T & InCurrency) => B): Partial<B>;
  /** Sends a change as based on the trip that the form was opened on. For `useForm`. */
  submit(edit: TripEdit): Promise<Outcome>;
  /** Call it when the form is closed, if it is one that is kept `always`. */
  forget(): void;
  /** The values are from before the login ended. */
  restored: boolean;
}

/**
 * A form for something in a trip, which can change elsewhere while the form is
 * open. `start` is what the form would start with now, `amount` the name of its amount.
 * `always` is for forms that a change to the trip can take off the page.
 */
export function useTripForm<A extends string, T extends Record<A, string>>(
  { me, trip, edit }: { me: Me; trip: TripView; edit: TripEditor },
  name: string,
  start: T,
  amount: A,
  always = false,
): TripForm<T> {
  const now: T & InCurrency = { ...start, currency: trip.currency };
  const typed = useTyped(me.id, name, now, { opened: { version: trip.version }, upToDate: edit.upToDate }, always);
  const { values, opened } = typed;
  const hasAmount = values[amount].trim() !== '';

  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
  });

  const onGone = useEffectEvent(() => edit.release(opened!));
  useEffect(() => () => onGone(), []);

  return {
    values,
    forget: typed.forget,
    restored: typed.restored,
    currency: hasAmount ? values.currency : trip.currency,
    // Only an amount that is typed anew is in the currency of now. More digits do not change what the first ones meant.
    change: (changes) => typed.change({ ...(amount in changes && !hasAmount && { currency: trip.currency }), ...changes } as Partial<T & InCurrency>),
    changed: (read) => {
      const after = read(values);
      const isRetyped = values.currency !== typed.start.currency;
      // The same number is another amount in another currency.
      const amounts = Object.entries(after).filter(([field, value]) => isRetyped && field.endsWith('Minor') && value);
      return { ...changedFields(read(typed.start), after), ...Object.fromEntries(amounts) };
    },
    submit: async (change) => {
      try {
        return await edit.submit({ ...change, currency: values.currency }, opened!);
      } catch (error) {
        if (error instanceof ApiError && error.code === 'CURRENCY_CHANGED') {
          const { [amount]: current, currency } = latest.current;
          typed.restart({ [amount]: current, currency } as Partial<T & InCurrency>);
        }
        throw error;
      }
    },
  };
}
