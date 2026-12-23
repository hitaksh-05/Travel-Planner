interface Hosts {
  /** Only while developing: React and Next.js then need `eval`. */
  development: boolean;
  /** Error reports from browsers go to its host, if one is set. */
  sentryDsn?: string;
}

/**
 * What browsers may load and do on every page. Kept the same for all of them, so
 * that most pages can be made once, while building, and served from Vercel's
 * network.
 *
 * That is why inline scripts are allowed: Next.js puts some into every page,
 * and allowing just those needs a number that is new for each visit, so every
 * page would have to be made anew each time. Scripts from other sites stay
 * blocked, as do connections, frames and forms to them. The app never puts
 * HTML from people into a page.
 */
export function contentSecurityPolicy({ development, sentryDsn }: Hosts): string {
  const reports = sentryDsn ? [new URL(sentryDsn).origin] : [];
  const rules: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...(development ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'"],
    // Travellers add links to pictures from any site. Maps are pictures too.
    'img-src': ["'self'", 'https:', 'data:'],
    'font-src': ["'self'"],
    'connect-src': ["'self'", ...reports],
    'frame-src': ["'none'"],
    'frame-ancestors': ["'none'"],
    'form-action': ["'self'"],
    'base-uri': ["'none'"],
    'object-src': ["'none'"],
  };
  return Object.entries(rules)
    .map(([name, sources]) => [name, ...sources].join(' '))
    .join('; ');
}

/** Vercel adds `Strict-Transport-Security` itself. */
export const securityHeaders = (hosts: Hosts) => [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy(hosts) },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // For browsers that do not know `frame-ancestors`.
  { key: 'X-Frame-Options', value: 'DENY' },
  // Other sites learn at most which site a visitor comes from, not the page.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];
