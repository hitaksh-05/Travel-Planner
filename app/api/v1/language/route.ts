import { z } from 'zod';
import { LOCALES } from '@/lib/domain/locale';
import { chooseLanguage } from '@/lib/server/language';
import { route } from '@/lib/server/http';

/** For visitors with and without an account. */
export const POST = route({ body: z.strictObject({ locale: z.enum(LOCALES) }) }, ({ body, headers, reply }) =>
  chooseLanguage(body.locale, headers, reply),
);
