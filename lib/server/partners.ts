import type { Partners } from '@/lib/domain/booking';
import { env } from './env';

/** The affiliate accounts that are set up, for the links that leave the site. */
export function partners(): Partners {
  const { BOOKING_AFFILIATE_ID: booking, GETYOURGUIDE_PARTNER_ID: getYourGuide } = env();
  return { ...(booking && { booking }), ...(getYourGuide && { getYourGuide }) };
}
