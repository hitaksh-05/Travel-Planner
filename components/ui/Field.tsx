import { useId, type ComponentProps, type ReactNode } from 'react';

interface Labels {
  label: string;
  /** Replaces the hint while it is there. */
  error?: string;
  hint?: string;
}

/** What `Field` gives to the control inside it. */
interface ControlProps {
  id: string;
  className: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
}

/** A label, hint and error around any control: `<Field label={…}>{(props) => <textarea {...props} />}</Field>`. */
export function Field({ label, error, hint, children }: Labels & { children(props: ControlProps): ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children({
        id,
        className: 'field-input',
        'aria-invalid': error ? true : undefined,
        'aria-describedby': note ? `${id}-note` : undefined,
      })}
      {note && (
        <p id={`${id}-note`} className={error ? 'field-error' : 'field-hint'}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, error, hint, ...input }: Labels & Omit<ComponentProps<'input'>, 'id' | 'className'>) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(props) => <input {...input} {...props} />}
    </Field>
  );
}

export function SelectField({
  label,
  error,
  hint,
  options,
  ...select
}: Labels & { options: { value: string; label: string }[] } & Omit<ComponentProps<'select'>, 'id' | 'className' | 'children'>) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(props) => (
        <select {...select} {...props}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
