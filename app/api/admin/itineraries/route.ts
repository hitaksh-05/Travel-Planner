import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/session';
import { connectDB } from '@/lib/db/mongoose';
import ReadyMadeItinerary from '@/models/ReadyMadeItinerary';
import { READY_MADE_ITINERARIES } from '@/lib/readyMadeItineraries';
import { z } from 'zod';
import { ensureReadyMadeItinerariesSeeded } from '@/lib/services/readyMadeService';

const ItineraryInput = z.object({
  title: z.string().min(2).max(120), slug: z.string().min(2).regex(/^[a-z0-9-]+$/), description: z.string().min(10), country: z.string().min(2), region: z.string().min(2), cities: z.array(z.string()).min(1), coverImage: z.string().url(), durationDays: z.number().int().min(1), durationNights: z.number().int().min(0), travelStyles: z.array(z.string()), bestTime: z.string().min(2), budgetCategory: z.enum(['Budget', 'Moderate', 'Premium']), estimatedBudget: z.number().min(0), costBreakdown: z.record(z.string(), z.number().min(0)), days: z.array(z.object({ dayNumber: z.number().int().min(1), city: z.string(), title: z.string(), description: z.string(), activities: z.array(z.string()), estimatedCost: z.number().min(0), food: z.number().min(0), transport: z.number().min(0), notes: z.string().optional() })), featured: z.boolean(), published: z.boolean(),
});

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    await connectDB();
    await ensureReadyMadeItinerariesSeeded();
    const items = await ReadyMadeItinerary.find({}).sort({ featured: -1, createdAt: -1 }).limit(500).lean();
    return NextResponse.json({ success: true, itineraries: items.length ? items : READY_MADE_ITINERARIES });
  } catch { return NextResponse.json({ success: true, itineraries: READY_MADE_ITINERARIES }); }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const parsed = ItineraryInput.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid itinerary', details: parsed.error.flatten() }, { status: 400 });
  try { await connectDB(); const item = await ReadyMadeItinerary.create(parsed.data); return NextResponse.json({ success: true, itinerary: item }, { status: 201 }); }
  catch { return NextResponse.json({ error: 'Unable to create itinerary' }, { status: 500 }); }
}

export { ItineraryInput };
