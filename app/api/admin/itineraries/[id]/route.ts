import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/session';
import { connectDB } from '@/lib/db/mongoose';
import ReadyMadeItinerary from '@/models/ReadyMadeItinerary';
import { ItineraryInput } from '../route';

interface RouteContext { params: Promise<{ id: string }>; }

export async function PATCH(req: NextRequest, context: RouteContext) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await context.params;
  const parsed = ItineraryInput.partial().safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid itinerary update', details: parsed.error.flatten() }, { status: 400 });
  try { await connectDB(); const item = await ReadyMadeItinerary.findOneAndUpdate({ $or: [{ slug: id }, { _id: id }] }, parsed.data, { new: true }).lean(); return item ? NextResponse.json({ success: true, itinerary: item }) : NextResponse.json({ error: 'Itinerary not found' }, { status: 404 }); }
  catch { return NextResponse.json({ error: 'Unable to update itinerary' }, { status: 500 }); }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await context.params;
  try { await connectDB(); const result = await ReadyMadeItinerary.deleteOne({ $or: [{ slug: id }, { _id: id }] }); return result.deletedCount ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Itinerary not found' }, { status: 404 }); }
  catch { return NextResponse.json({ error: 'Unable to delete itinerary' }, { status: 500 }); }
}
