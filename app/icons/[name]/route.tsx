import { ImageResponse } from 'next/og';
import { appIcon, ICONS, type IconName } from '@/lib/server/appIcon';

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(ICONS).map((name) => ({ name }));

export async function GET(_: Request, { params }: RouteContext<'/icons/[name]'>): Promise<ImageResponse> {
  return appIcon((await params).name as IconName);
}
