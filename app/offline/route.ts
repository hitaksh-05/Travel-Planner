import { isLocale, requestLocale } from '@/lib/domain/locale';
import { offlinePage } from '@/lib/server/offlinePage';
import { loadTexts } from '@/lib/server/texts';

/** For the service worker, which keeps it. `?lang=` names the language of the page that asked for it, else it is the visitor's. */
export async function GET(request: Request): Promise<Response> {
  const asked = new URL(request.url).searchParams.get('lang');
  const locale = isLocale(asked) ? asked : requestLocale(request.headers);
  const { offline } = await loadTexts(locale, 'offline');
  return new Response(offlinePage(locale, offline), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
}
