import type { Locale } from '@/lib/domain/locale';
import type en from '@/messages/en.server.json';

/** The texts that only the server has: emails and the frame of the legal pages. */
export const serverTexts = async (locale: Locale): Promise<typeof en> => (await import(`@/messages/${locale}.server.json`)).default;
