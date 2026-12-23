import { createTranslator } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import en from '@/messages/en.json';
import { errorText, fieldErrors } from './errorText';

/** Throw from `send` for a problem that the browser can see by itself. The names are those of the inputs. */
export class FieldProblem extends Error {
  constructor(readonly fields: Record<string, string>) {
    super('FieldProblem');
  }
}

interface Problems {
  /** Text for the whole form, when no field can show it. */
  error: string | null;
  /** Text by input name. */
  fields: Record<string, string>;
}
const t = createTranslator({ locale: 'en', messages: en, namespace: 'errors' });
const NONE: Problems = { error: null, fields: {} };

/**
 * Sends a form once per press, however fast someone clicks. Refused fields get
 * their text and the first gets the focus. Return `'leaving'` when another page
 * is about to load, so that the button stays busy until then.
 */
export function useForm(send: (values: FormData) => Promise<void | 'leaving'>): Problems & {
  busy: boolean;
  onSubmit(event: FormEvent<HTMLFormElement>): void;
  /** Takes the texts away, for when fields change places and no longer match them. */
  clear(): void;
} {
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState(NONE);
  const sending = useRef(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [problems]);

  const submit = async (element: HTMLFormElement) => {
    if (sending.current) return;
    sending.current = true;
    form.current = element;
    setBusy(true);
    setProblems(NONE);
    let leaving = false;
    try {
      leaving = (await send(new FormData(element))) === 'leaving';
    } catch (error) {
      const all = error instanceof FieldProblem ? error.fields : fieldErrors(error);
      const fields = besideInputs(all, (name) => element.elements.namedItem(name) !== null);
      setProblems({ fields, error: Object.keys(fields).length > 0 ? null : errorText(error) });
    }
    if (leaving) return;
    sending.current = false;
    setBusy(false);
  };

  return {
    ...problems,
    busy,
    clear: () => setProblems(NONE),
    onSubmit: (event) => {
      event.preventDefault();
      void submit(event.currentTarget);
    },
  };
}

/**
 * Texts by input name. The server names the exact place, such as
 * `days.0.activities.2`, while one input may hold the whole list; then the text
 * says which item it is about. Those without any input are left out.
 */
function besideInputs(texts: Record<string, string>, hasInput: (name: string) => boolean): Record<string, string> {
  const placed: Record<string, string> = {};
  for (const [path, text] of Object.entries(texts)) {
    const list = /^(.+)\.(\d+)$/.exec(path);
    if (hasInput(path)) placed[path] ??= text;
    else if (list && hasInput(list[1])) placed[list[1]] ??= t('listItem', { number: Number(list[2]) + 1, text });
  }
  return placed;
}
