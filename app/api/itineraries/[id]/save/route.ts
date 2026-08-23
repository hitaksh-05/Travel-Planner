import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/session';
import { connectDB } from '@/lib/db/mongoose';
import ReadyMadeItinerary from '@/models/ReadyMadeItinerary';
import User from '@/models/User';

interface RouteContext { params: Promise<{ id: string }>; }

export async function POST(req: NextRequest, context: RouteContext) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: 'Please log in to save itineraries' }, { status: 401 });
  const { id } = await context.params;
  const saved = req.nextUrl.searchParams.get('saved') !== 'false';

  try {
    await connectDB();
    const itinerary = await ReadyMadeItinerary.findOne({ $or: [{ slug: id }, { _id: id }], published: true }).select('slug').lean();
    const itineraryId = itinerary?.slug || id;
    const update = saved ? { $addToSet: { savedItineraries: itineraryId } } : { $pull: { savedItineraries: itineraryId } };
    const updated = await User.findByIdAndUpdate(user.id, update, { new: true }).select('savedItineraries').lean();
    return NextResponse.json({ success: true, savedItineraries: updated?.savedItineraries || [] });
  } catch (error) {
    console.error('Itinerary save error:', error);
    return NextResponse.json({ error: 'Unable to save itinerary' }, { status: 500 });
  }
}
