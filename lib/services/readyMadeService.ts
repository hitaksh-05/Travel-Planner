import ReadyMadeItinerary from '@/models/ReadyMadeItinerary';
import { READY_MADE_ITINERARIES } from '@/lib/readyMadeItineraries';

export async function ensureReadyMadeItinerariesSeeded() {
  const count = await ReadyMadeItinerary.countDocuments();
  if (count === 0) {
    await ReadyMadeItinerary.insertMany(READY_MADE_ITINERARIES, { ordered: false });
  }
}
