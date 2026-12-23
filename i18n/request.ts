import { getRequestConfig } from 'next-intl/server';
import en from '@/messages/en.json';

/** One language for now, so no address names it. */
export default getRequestConfig(async () => ({ locale: 'en', messages: en, timeZone: 'UTC' }));
