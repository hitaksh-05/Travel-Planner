import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db/mongoose';
import ReadyMadeItinerary from '@/models/ReadyMadeItinerary';
import { READY_MADE_ITINERARIES } from '@/lib/readyMadeItineraries';
import { ensureReadyMadeItinerariesSeeded } from '@/lib/services/readyMadeService';

interface RouteContext { params: Promise<{ id: string }>; }

export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    await connectDB();
    await ensureReadyMadeItinerariesSeeded();
    const databaseItem = await ReadyMadeItinerary.findOne({ $or: [{ slug: id }, { _id: id }], published: true }).lean();
    if (databaseItem) return NextResponse.json({ success: true, itinerary: databaseItem });
  } catch (error) {
    console.warn('Itinerary detail database fallback:', error);
  }

  const itinerary = READY_MADE_ITINERARIES.find((item) => item.id === id || item.slug === id);
  return itinerary
    ? NextResponse.json({ success: true, itinerary })
    : NextResponse.json({ error: 'Itinerary not found' }, { status: 404 });
}
