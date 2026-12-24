/** The parts of a Sentry event that may leave this site. */
interface Frame {
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app?: boolean;
}
interface Fault {
  type?: string;
  value?: string;
  stacktrace?: { frames?: Frame[] };
}
interface Report {
  event_id?: string;
  timestamp?: number;
  level?: string;
  platform?: string;
  environment?: string;
  release?: string;
  message?: string;
  exception?: { values?: Fault[] };
  tags?: Record<string, unknown>;
  sdk?: unknown;
}

const TAGS = ['fault', 'ref', 'method', 'path'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Whoever has the key of a shared trip can open it. */
export const hideShareKeys = (text: string): string => text.replace(/(\/shared\/)[^/\s"'<>()]+/g, '$1[key]');

/** Removes email addresses, what follows `?` or `#` in addresses, and the keys of shared trips. */
function hidePersonal(text: string): string {
  return hideShareKeys(text.replace(/[?#][^\s"'<>()]*=[^\s"'<>()]*/g, ''))
    .replace(/[^\s@/"'<>(),;:=]+(?:@|%40)[^\s@/"'<>(),;:]+/gi, '[email]');
}

/** For free text. Also removes anything that looks like a token: long, with letters and digits, and not an id. */
export function hideSecrets(text: string): string {
  return hidePersonal(text).replace(/[\w-]{20,}/g, (word) =>
    /\d/.test(word) && /[a-z]/i.test(word) && !UUID.test(word) ? '[secret]' : word,
  );
}

/**
 * Copies only what is needed to find a fault. Everything else, such as the
 * request, cookies, the person and what happened before, is left out, also if
 * a later version of the library starts to collect more.
 */
export function cleanReport<E extends object>(event: E): E {
  const { event_id, timestamp, level, platform, environment, release, message, exception, tags, sdk } = event as Report;
  const report: Report = {
    event_id,
    timestamp,
    level,
    platform,
    environment,
    release,
    sdk,
    message: message && hideSecrets(message),
    exception: exception && {
      values: exception.values?.map(({ type, value, stacktrace }) => ({
        type: type && hideSecrets(type),
        value: value && hideSecrets(value),
        stacktrace: stacktrace && { frames: stacktrace.frames?.map(cleanFrame) },
      })),
    },
    tags: Object.fromEntries(
      TAGS.flatMap((name) => (typeof tags?.[name] === 'string' ? [[name, hideSecrets(tags[name])]] : [])),
    ),
  };
  return report as E;
}

function cleanFrame({ filename, function: name, lineno, colno, in_app }: Frame): Frame {
  return { filename: filename && hidePersonal(filename), function: name && hidePersonal(name), lineno, colno, in_app };
}
