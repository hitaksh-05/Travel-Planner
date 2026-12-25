import { appIcon } from '@/lib/server/appIcon';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

// iPhones cut the corners themselves.
export default function Icon() {
  return appIcon('maskable', size.width);
}
