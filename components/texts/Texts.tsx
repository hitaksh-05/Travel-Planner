import { getLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { loadTexts, type TextFiles } from '@/lib/server/texts';
import { AddTexts } from './AddTexts';

/** Sends the browser these files of texts, in the language of the visitor only. */
export async function Texts({ of, children }: { of: Exclude<keyof TextFiles, 'common' | 'server' | 'offline'>[]; children: ReactNode }) {
  const locale = await getLocale();
  const files = await Promise.all(of.map((file) => loadTexts(locale, file)));
  return files.reduceRight<ReactNode>((inside, texts) => <AddTexts texts={texts}>{inside}</AddTexts>, children);
}
