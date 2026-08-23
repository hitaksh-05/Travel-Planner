import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/session';
import { connectDB } from '@/lib/db/mongoose';
import ReadyMadeItinerary from '@/models/ReadyMadeItinerary';
import { READY_MADE_ITINERARIES } from '@/lib/readyMadeItineraries';
import Trip from '@/models/Trip';

interface RouteContext { params: Promise<{ id: string }>; }

export async function POST(req: NextRequest, context: RouteContext) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: 'Please log in to use an itinerary' }, { status: 401 });
  const { id } = await context.params;

  try {
    await connectDB();
    const databaseItem = await ReadyMadeItinerary.findOne({ $or: [{ slug: id }, { _id: id }], published: true }).lean();
    const itinerary = databaseItem || READY_MADE_ITINERARIES.find((item) => item.id === id || item.slug === id);
    if (!itinerary) return NextResponse.json({ error: 'Itinerary not found' }, { status: 404 });

    const tripId = `trip-ready-${Date.now()}`;
    const stops = itinerary.days.map((day, index) => ({ id: `stop-${Date.now()}-${index}`, cityId: day.city.toLowerCase().replace(/[^a-z0-9]+/g, '-'), order: index + 1, startDate: '', endDate: '', durationDays: 1 }));
    const activities = itinerary.days.flatMap((day, dayIndex) => day.activities.map((activity, activityIndex) => ({ id: `activity-${Date.now()}-${dayIndex}-${activityIndex}`, customName: activity, stopId: stops[dayIndex]?.id, dayIndex: day.dayNumber, timeSlot: `${9 + activityIndex * 4}:00`, durationMinutes: 120, cost: Math.round(day.estimatedCost / Math.max(day.activities.length, 1)), category: 'Sightseeing', completed: false })));
    const trip = await Trip.create({ userId: user.id, name: `${itinerary.title} (My version)`, description: `Customized from the ready-made itinerary: ${itinerary.title}. ${itinerary.description}`, coverImage: itinerary.coverImage, budget: itinerary.estimatedBudget, status: 'upcoming', isPublic: false, publicId: tripId, stops, activities, customExpenses: [] });
    return NextResponse.json({ success: true, trip: trip.toObject() }, { status: 201 });
  } catch (error) {
    console.error('Use itinerary error:', error);
    return NextResponse.json({ error: 'Unable to create trip from itinerary' }, { status: 500 });
  }
}
