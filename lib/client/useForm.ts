import { useEffect, useRef, useState, type FormEvent } from 'react';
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
const NONE: Problems = { error: null, fields: {} };

/**
 * Sends a form once per press, however fast someone clicks. Refused fields get
 * their text and the first gets the focus. Return `'leaving'` when another page
 * is about to load, so that the button stays busy until then.
 */
export function useForm(send: (values: FormData) => Promise<void | 'leaving'>): Problems & {
  busy: boolean;
  onSubmit(event: FormEvent<HTMLFormElement>): void;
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
      const fields = Object.fromEntries(Object.entries(all).filter(([name]) => element.elements.namedItem(name)));
      setProblems({ fields, error: Object.keys(fields).length > 0 ? null : errorText(error) });
    }
    if (leaving) return;
    sending.current = false;
    setBusy(false);
  };

  return {
    ...problems,
    busy,
    onSubmit: (event) => {
      event.preventDefault();
      void submit(event.currentTarget);
    },
  };
}
