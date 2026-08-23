import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db/mongoose';
import ReadyMadeItinerary from '@/models/ReadyMadeItinerary';
import { READY_MADE_ITINERARIES } from '@/lib/readyMadeItineraries';
import { ensureReadyMadeItinerariesSeeded } from '@/lib/services/readyMadeService';

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get('q')?.trim().toLowerCase() || '';
  const region = req.nextUrl.searchParams.get('region') || 'All';
  const style = req.nextUrl.searchParams.get('style') || 'All';
  const duration = req.nextUrl.searchParams.get('duration') || 'All';
  const budget = req.nextUrl.searchParams.get('budget') || 'All';

  try {
    await connectDB();
    await ensureReadyMadeItinerariesSeeded();
    const databaseItems = await ReadyMadeItinerary.find({ published: true }).sort({ featured: -1, createdAt: -1 }).lean();
    if (databaseItems.length > 0) return NextResponse.json({ success: true, itineraries: databaseItems });
  } catch (error) {
    console.warn('Itinerary database fallback:', error);
  }

  const filtered = READY_MADE_ITINERARIES.filter((item) => {
    const searchable = [item.title, item.country, item.region, ...item.cities, ...item.travelStyles, item.description].join(' ').toLowerCase();
    const matchesQuery = !query || searchable.includes(query);
    const matchesRegion = region === 'All' || item.region === region;
    const matchesStyle = style === 'All' || item.travelStyles.includes(style);
    const matchesDuration = duration === 'All' || (duration === '3-5' && item.durationDays <= 5) || (duration === '6-8' && item.durationDays >= 6 && item.durationDays <= 8) || (duration === '9-14' && item.durationDays >= 9 && item.durationDays <= 14) || (duration === '14+' && item.durationDays > 14);
    const matchesBudget = budget === 'All' || item.budgetCategory === budget;
    return matchesQuery && matchesRegion && matchesStyle && matchesDuration && matchesBudget;
  });

  return NextResponse.json({ success: true, itineraries: filtered });
}
