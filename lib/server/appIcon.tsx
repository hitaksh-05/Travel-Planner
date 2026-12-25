import { ImageResponse } from 'next/og';
import common from '@/messages/en.json';

/** `maskable` may be cut to any shape, so its mark is smaller and it has no rounded corners. */
export const ICONS = {
  '192': { size: 192, text: 0.44, radius: 0.22 },
  '512': { size: 512, text: 0.44, radius: 0.22 },
  maskable: { size: 512, text: 0.34, radius: 0 },
} as const;
export type IconName = keyof typeof ICONS;

/** The mark from the header, drawn while building. */
export function appIcon(name: IconName, size: number = ICONS[name].size): ImageResponse {
  const { text, radius } = ICONS[name];
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#2A1F27',
          color: '#FDF0E7',
          borderRadius: size * radius,
          fontSize: size * text,
        }}
      >
        {common.site.initials}
      </div>
    ),
    { width: size, height: size },
  );
}
