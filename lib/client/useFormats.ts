import { useLocale } from 'next-intl';
import { formatsFor, type Formats } from './format';

/** Dates, numbers and money as the page's language writes them. */
export const useFormats = (): Formats => formatsFor(useLocale());
