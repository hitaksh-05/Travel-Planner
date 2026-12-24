import type { ConfirmDetails, TripView } from '@/lib/domain/types';
import { ApiError } from './api';

/** One change to a trip, as plain data, so that it can wait in the browser's storage. */
export interface TripEdit {
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Below the trip's own address, such as `/stops/order`; empty for the trip itself. */
  path: string;
  /** Without `version` and `confirm`, which are added when it is sent. */
  body?: Record<string, unknown>;
  /** Tells apart edits of different things that have the same address, such as the orders of two days. */
  target?: string;
  /** What it changes, in words, for when it could not be saved. */
  text: string;
  /** What someone typed, shown with `text` so that it is never lost from sight. */
  typed?: string[];
  /** Of the amounts in `body`. It is not sent once the trip has another one, or €50 would become ¥50. */
  currency?: string;
  /** The trip as it will be. It may be applied twice, so it must set values, not add to them. */
  preview?(trip: TripView): TripView;
}

/** What a form was opened on. The queue moves it on when the traveller applies the form's change to a newer trip. */
export interface Opened {
  version: number;
}

/** An edit as it waits in the storage. */
export interface KeptEdit extends TripEdit {
  /** `logged-out` if missing. */
  because?: OfferReason;
}

/** `declined` in the question before saving, `discarded` after a conflict, `replaced` by a later edit of the same. */
export type Outcome = 'saved' | 'declined' | 'discarded' | 'replaced';

/**
 * Why edits wait for the traveller's word: the trip was changed elsewhere, or an
 * answer was lost and they may be saved already, or the login had ended, or the
 * page was left after they could not be saved.
 */
export type OfferReason = 'stale' | 'unanswered' | 'logged-out' | 'unsaved';

interface Item {
  edit: TripEdit;
  /** Sent by a form that is still open and shows its own errors. */
  form: boolean;
  /** Without it, the edit is meant for the trip as it is when it is sent. */
  opened?: Opened;
  confirm?: true;
  settle(outcome: Outcome): void;
  refuse(error: unknown): void;
}

interface State {
  /** The first is being sent, or asked about. */
  queue: Item[];
  asking: ConfirmDetails | null;
  failed: { items: Item[]; error: unknown } | null;
  offer: { items: Item[]; reason: OfferReason } | null;
  /** Since the last edit was made. */
  saved: boolean;
}

interface Outside {
  version(): number;
  send(edit: TripEdit, body: Record<string, unknown>): Promise<TripView>;
  /** Resolves when the trip is on screen. */
  store(trip: TripView): Promise<void>;
  /** Puts edits in the storage, in place of those there. */
  keep(userId: string, edits: KeptEdit[]): void;
  /** Reports an edit that failed when its page was already gone. It is still there when they return. */
  tell(edit: TripEdit, error: unknown): void;
}

export const NO_EDITS: State = { queue: [], asking: null, failed: null, offer: null, saved: false };

/** Saves the edits of a trip one after another, each based on the answer to the one before. */
export class EditQueue {
  state = NO_EDITS;
  /** `left`: another page is shown, but edits still go out. `ended`: logged out, so nothing may be sent or kept. */
  #page: 'open' | 'left' | 'ended' = 'open';
  /** Remembered, because when the login ends the page has already forgotten who it was. */
  #userId: string | null = null;
  #working = false;
  #listeners = new Set<() => void>();
  /** The version that edits were based on whose answer never came, by their contents. */
  #unanswered = new Map<string, number>();
  /** The versions that this tab's own edits led to, by the version before. */
  #own = new Map<number, number>();

  constructor(private readonly outside: Outside) {}

  listen = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  /** Rejects only for forms. */
  add(edit: TripEdit, form: boolean, opened?: Opened): Promise<Outcome> {
    return new Promise((settle, refuse) => {
      const { queue, failed, offer } = this.state;
      const [current, ...waiting] = queue;
      const item = { edit, form, opened, settle, refuse };
      this.#set({
        queue: [...(current ? [current] : []), ...this.#without(waiting, edit), item],
        failed: failed && some({ ...failed, items: this.#without(failed.items, edit) }),
        saved: false,
      });
      if (offer) this.#offer({ ...offer, items: this.#without(offer.items, edit) });
      void this.#work();
    });
  }

  /** Whose edits these are. Returns false if that was known already. */
  belongTo(userId: string): boolean {
    const isNew = this.#userId !== userId;
    this.#userId = userId;
    return isNew;
  }

  open(): void {
    if (this.#page === 'left') this.#page = 'open';
  }

  /** The forms are gone with the page, so from now on their edits are kept like all others. */
  leave(): void {
    if (this.#page === 'ended') return;
    this.#page = 'left';
    const { queue, offer } = this.state;
    for (const item of [...queue, ...(offer?.items ?? [])]) item.form = false;
    this.#set({ saved: false });
    this.#keepFailed();
  }

  /** The form that was opened on this is gone, so from now on its edits are treated like all others. */
  release(opened: Opened): void {
    const { queue, offer } = this.state;
    const sent = [...queue, ...(offer?.items ?? [])].filter((item) => item.form && item.opened === opened);
    for (const item of sent) item.form = false;
    if (sent.length > 0) this.#keepFailed();
  }

  /** Offers what was kept when the login ended or the page was left. */
  restore(edits: KeptEdit[]): void {
    const reasons = edits.map(({ because = 'logged-out' }) => because);
    const items = edits.map((edit) => ({ edit, form: false, settle: () => {}, refuse: () => {} }));
    this.#hold(items, reasons.includes('unanswered') ? 'unanswered' : reasons[0]);
  }

  /**
   * The newest version that differs from this one only by this tab's own edits. If
   * the trip has a later one, something was changed elsewhere since.
   */
  upToDate({ version }: Opened): Opened {
    let newest = version;
    while (this.#own.has(newest)) newest = this.#own.get(newest)!;
    return { version: newest };
  }

  answer(accepted: boolean): void {
    const [item, ...others] = this.state.queue;
    if (!this.state.asking) return;
    if (accepted) item.confirm = true;
    else item.settle('declined');
    this.#set({ asking: null, queue: accepted ? this.state.queue : others });
    void this.#work();
  }

  /** Sends failed edits again, or with `again: false` forgets them. */
  settleFailed(again: boolean): void {
    const { items } = this.state.failed ?? { items: [] };
    this.#set({ failed: null });
    this.#resolve(items, again);
  }

  settleOffer(apply: boolean): void {
    const { items } = this.state.offer ?? { items: [] };
    // Now they are meant for the trip as it is on screen.
    for (const { edit, opened } of items) {
      this.#unanswered.delete(contentsOf(edit));
      if (apply && opened) opened.version = this.outside.version();
    }
    this.#offer(null);
    this.#resolve(items, apply);
  }

  /** For when the login has ended. Forms keep what was typed in them by themselves. */
  keepUnsent(): void {
    this.#keepAll('logged-out', this.state.queue);
  }

  end(): void {
    this.#page = 'ended';
    this.#set(NO_EDITS);
  }

  async #work(): Promise<void> {
    if (this.#working) return;
    this.#working = true;
    while (this.state.queue.length > 0 && !this.state.asking) await this.#send(this.state.queue[0]);
    this.#working = false;
  }

  async #send(item: Item): Promise<void> {
    const { edit, confirm } = item;
    const contents = contentsOf(edit);
    const version = this.#unanswered.get(contents) ?? (item.opened ? this.upToDate(item.opened).version : this.outside.version());
    let error: unknown;
    try {
      const trip = await this.outside.send(edit, { ...edit.body, version, ...(confirm && { confirm }) });
      this.#unanswered.delete(contents);
      if (this.#page === 'ended') return;
      if (trip.version === version + 1) this.#own.set(version, trip.version);
      await this.outside.store(trip);
      this.#set({ queue: this.state.queue.filter((other) => other !== item), saved: true });
      item.settle('saved');
      return;
    } catch (failure) {
      error = failure;
    }
    if (this.#page === 'ended') return;
    // The traveller agreed to what was asked then, not to whatever it would be next time.
    item.confirm = undefined;
    const { code, status, details } = error instanceof ApiError ? error : new ApiError(500, 'INTERNAL');
    const waiting = this.state.queue.slice(1);

    if (code === 'LOGIN_REQUIRED') {
      const items = this.state.queue.filter(({ form }) => !form);
      this.#set({ queue: [] });
      if (items.length > 0) this.#hold(items, 'logged-out');
      this.keepUnsent();
      if (item.form) item.refuse(error);
    } else if (waiting.some((later) => replaces(later.edit, edit))) {
      this.#set({ queue: waiting });
      item.settle('replaced');
    } else if (code === 'CONFIRM_REQUIRED' && this.#page === 'open') {
      this.#set({ asking: details as ConfirmDetails });
    } else if (code === 'STALE_VERSION') {
      const lost = this.#unanswered.has(contents);
      await this.outside.store((details as { trip: TripView }).trip);
      const items = this.state.queue;
      this.#set({ queue: [] });
      this.#hold(items, lost ? 'unanswered' : 'stale');
      if (this.#page === 'left') this.outside.tell(edit, error);
    } else {
      // Without a clear answer it may be saved. The old version then keeps it from being saved twice.
      if (status === 0 || status >= 500) this.#unanswered.set(contents, version);
      else this.#unanswered.delete(contents);
      if (item.form) {
        this.#set({ queue: waiting });
        item.refuse(error);
      } else {
        const { failed } = this.state;
        const items = [...(failed?.items ?? []), item, ...waiting.filter(({ form }) => !form)];
        this.#set({ queue: waiting.filter(({ form }) => form), failed: { items, error } });
        if (this.#page === 'left') this.outside.tell(edit, error);
      }
    }
  }

  #keepFailed(): void {
    this.#keepAll('unsaved');
  }

  /** Puts everything that waits for the traveller's word in the storage, in case the page is loaded anew. */
  #keepAll(because: OfferReason, queue: Item[] = []): void {
    if (this.#userId === null || this.#page === 'ended') return;
    const { failed, offer } = this.state;
    const kept = (items: Item[], reason: OfferReason): KeptEdit[] =>
      items.flatMap(({ edit, form }) =>
        form ? [] : [{ ...edit, because: this.#unanswered.has(contentsOf(edit)) ? 'unanswered' : reason }],
      );
    this.outside.keep(this.#userId, [
      ...(offer ? kept(offer.items, offer.reason) : []),
      ...kept(failed?.items ?? [], because),
      ...kept(queue, because),
    ]);
  }

  #hold(items: Item[], reason: OfferReason): void {
    this.#offer({ items: [...(this.state.offer?.items ?? []), ...items], reason });
  }

  #offer(offer: State['offer']): void {
    this.#set({ offer: offer && some(offer) });
  }

  #resolve(items: Item[], send: boolean): void {
    if (send) this.#set({ queue: [...this.state.queue, ...items], saved: false });
    else for (const item of items) item.settle('discarded');
    void this.#work();
  }

  #without(items: Item[], edit: TripEdit): Item[] {
    return items.filter((item, i) => {
      // A new order counts on what was done before it.
      const needed = items.slice(i + 1).some((later) => later.edit.method === 'PUT' && later.edit.path !== edit.path);
      if (needed || !replaces(edit, item.edit)) return true;
      item.settle('replaced');
      return false;
    });
  }

  #set(changes: Partial<State>): void {
    const { failed, offer } = this.state;
    this.state = { ...this.state, ...changes };
    if (failed !== this.state.failed || offer !== this.state.offer) this.#keepFailed();
    for (const listener of this.#listeners) listener();
  }
}

const contentsOf = ({ method, path, body }: TripEdit) => JSON.stringify([method, path, body]);

const some = <T extends { items: Item[] }>(held: T): T | null => (held.items.length > 0 ? held : null);

/** Whether `later` sets everything that `earlier` does, so that the earlier one is not needed any more. */
function replaces(later: TripEdit, earlier: TripEdit): boolean {
  const setsValues = later.method === 'PATCH' || later.method === 'PUT';
  const sameThing = later.method === earlier.method && later.path === earlier.path && later.target === earlier.target;
  if (!setsValues || !sameThing) return false;
  return Object.keys(earlier.body ?? {}).every((name) => name in (later.body ?? {}));
}
