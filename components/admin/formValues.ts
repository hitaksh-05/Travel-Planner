/** Reads the fields of a form by name, as the server wants them. */
export function formValues(form: FormData) {
  const raw = (name: string) => String(form.get(name) ?? '').replaceAll('\r\n', '\n');
  return {
    raw,
    text: (name: string) => raw(name).trim(),
    /** Null when empty. */
    link: (name: string) => raw(name).trim() || null,
    number: (name: string) => Number(raw(name)),
    checked: (name: string) => form.get(name) !== null,
    /** One item per line, without empty ones. */
    lines: (name: string) =>
      raw(name)
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
  };
}
