import { localeOf } from '@/lib/domain/locale';
import { loadTexts } from '@/lib/server/texts';

/** What a phone needs to put the site on its home screen, in the language of `?lang=`. */
export async function GET(request: Request): Promise<Response> {
  const locale = localeOf(new URL(request.url).searchParams.get('lang') ?? undefined, request.headers.get('accept-language'));
  const { name, description } = (await loadTexts(locale, 'common')).site;
  const icon = (file: string, size: number, purpose = 'any') => ({ src: `/icons/${file}`, sizes: `${size}x${size}`, type: 'image/png', purpose });
  return Response.json(
    {
      id: '/',
      name,
      short_name: name,
      description,
      lang: locale,
      // Without a connection it shows the saved trips.
      start_url: '/dashboard',
      scope: '/',
      display: 'standalone',
      theme_color: '#10261F',
      background_color: '#F5F1E8',
      icons: [icon('192', 192), icon('512', 512), icon('maskable', 512, 'maskable')],
    },
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
}
