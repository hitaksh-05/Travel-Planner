import { z } from 'zod';

const text = z.string().min(1);
const productionOnly = {
  SMTP_HOST: text,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535),
  SMTP_USER: text,
  SMTP_PASS: text,
  CRON_SECRET: text,
};
/** Its key is sent there, so only over HTTPS, or to this computer. */
const providerAddress = z.url({ protocol: /^https?$/ }).refine((address) => {
  const { protocol, hostname } = new URL(address);
  return protocol === 'https:' || ['localhost', '127.0.0.1'].includes(hostname);
});
/** It goes into addresses that travellers open. */
const partnerId = z.string().regex(/^[\w-]{1,64}$/);
const common = z.object({
  DATABASE_URL: text,
  /** The certificate of the database's own authority, for hosts such as Supabase that use one. */
  DATABASE_CA: text.optional(),
  DIRECT_URL: text,
  APP_URL: z.url({ protocol: /^https?$/ }),
  AUTH_SECRET: z.string().min(32),
  MAIL_FROM: text,
  /** Shown to visitors and in emails. */
  CONTACT_EMAIL: z.email(),
  SENTRY_DSN: text.optional(),
  /** For places to visit. Without it, cities only have the activities that are saved already. */
  GEOAPIFY_API_KEY: text.optional(),
  /** For the trip assistant, which is not shown without a key. Any service with the usual chat completions address. */
  ASSISTANT_BASE_URL: providerAddress.optional(),
  ASSISTANT_API_KEY: text.optional(),
  ASSISTANT_MODEL: text.optional(),
  /** Asked when the first one fails. */
  ASSISTANT_FALLBACK_BASE_URL: providerAddress.optional(),
  ASSISTANT_FALLBACK_API_KEY: text.optional(),
  ASSISTANT_FALLBACK_MODEL: text.optional(),
  /** Messages of all people together, in a day and in a minute. */
  ASSISTANT_DAILY_LIMIT: z.coerce.number().int().min(0).max(1_000_000).optional(),
  ASSISTANT_MINUTE_LIMIT: z.coerce.number().int().min(0).max(1_000_000).optional(),
  /** Ids of affiliate accounts, added to the links to those sites. Both are optional. */
  BOOKING_AFFILIATE_ID: partnerId.optional(),
  GETYOURGUIDE_PARTNER_ID: partnerId.optional(),
  /** Set by Vercel: the addresses of this deployment, without `https://`. */
  VERCEL_URL: text.optional(),
  VERCEL_BRANCH_URL: text.optional(),
});

/** A key is no use without its address and model. */
function checkAssistant(values: z.infer<typeof common>, ctx: z.RefinementCtx): void {
  for (const each of ['ASSISTANT', 'ASSISTANT_FALLBACK'] as const) {
    if (!values[`${each}_API_KEY`]) continue;
    for (const name of [`${each}_BASE_URL`, `${each}_MODEL`] as const) {
      if (!values[name]) ctx.addIssue({ code: 'custom', path: [name] });
    }
  }
}
const developmentSchema = common.extend(z.object(productionOnly).partial().shape).superRefine(checkAssistant);
const productionSchema = common.extend(productionOnly).superRefine(checkAssistant);

export type Env = z.infer<typeof developmentSchema>;

/** Checks every setting at once. The error names the bad ones but never shows their values. */
export function loadEnv(source: Record<string, string | undefined>): Env {
  // `.env` files write an unset value as an empty string.
  const values = Object.fromEntries(Object.entries(source).filter(([, value]) => value));
  const schema = source.NODE_ENV === 'production' ? productionSchema : developmentSchema;
  const result = schema.safeParse(values);
  if (result.success) return result.data;

  const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
  const missing = names.filter((name) => !(name in values));
  const invalid = names.filter((name) => name in values);
  throw new Error(
    [
      missing.length > 0 && `Missing environment variables: ${missing.join(', ')}.`,
      invalid.length > 0 && `Invalid environment variables: ${invalid.join(', ')}.`,
      'See .env.example.',
    ]
      .filter(Boolean)
      .join(' '),
  );
}

let cached: Env | undefined;

/** The server's settings, read on first use so that a build needs none of them. */
export function env(): Env {
  return (cached ??= loadEnv(process.env));
}
