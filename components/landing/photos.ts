/*
 * Photos the site's owner has put in `public/hero/` and `public/cities/`, named
 * after the city (`rome.webp`). next.config.ts lists them while building.
 */
const OWN = (process.env.NEXT_PUBLIC_PHOTOS ?? '').split(',');

export function ownPhoto(folder: 'hero' | 'cities', cityKey: string): string | null {
  const file = OWN.find((each) => each.startsWith(`${folder}/${cityKey}.`));
  return file ? `/${file}` : null;
}
