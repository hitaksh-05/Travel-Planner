import { z } from 'zod';

const text = z.string().min(1);
const productionOnly = {
  SMTP_HOST: text,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535),
  SMTP_USER: text,
  SMTP_PASS: text,
  CRON_SECRET: text,
};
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
  /** Set by Vercel: the addresses of this deployment, without `https://`. */
  VERCEL_URL: text.optional(),
  VERCEL_BRANCH_URL: text.optional(),
});
const developmentSchema = common.extend(z.object(productionOnly).partial().shape);
const productionSchema = common.extend(productionOnly);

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
