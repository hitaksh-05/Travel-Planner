import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/session';
import { connectDB } from '@/lib/db/mongoose';
import City from '@/models/City';
import { z } from 'zod';

const DestinationSchema = z.object({
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/), name: z.string().min(2), country: z.string().min(2), region: z.string().min(2),
  description: z.string().min(10), image: z.string().url(), costIndex: z.enum(['Budget', 'Moderate', 'Luxury']), dailyAvgCost: z.number().min(0), popularity: z.number().min(0).max(100), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
});

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try { await connectDB(); const cities = await City.find({}).sort({ popularity: -1 }).limit(500).lean(); return NextResponse.json({ success: true, cities }); }
  catch { return NextResponse.json({ error: 'Unable to load destinations' }, { status: 500 }); }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const parsed = DestinationSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid destination', details: parsed.error.flatten() }, { status: 400 });
  try { await connectDB(); const city = await City.create(parsed.data); return NextResponse.json({ success: true, city }, { status: 201 }); }
  catch { return NextResponse.json({ error: 'Unable to create destination' }, { status: 500 }); }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const id = req.nextUrl.searchParams.get('id'); const parsed = DestinationSchema.partial().safeParse(await req.json());
  if (!id || !parsed.success) return NextResponse.json({ error: 'Invalid destination update' }, { status: 400 });
  try { await connectDB(); const city = await City.findOneAndUpdate({ $or: [{ slug: id }, { _id: id }] }, parsed.data, { new: true }).lean(); return city ? NextResponse.json({ success: true, city }) : NextResponse.json({ error: 'Destination not found' }, { status: 404 }); }
  catch { return NextResponse.json({ error: 'Unable to update destination' }, { status: 500 }); }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const id = req.nextUrl.searchParams.get('id'); if (!id) return NextResponse.json({ error: 'Destination id required' }, { status: 400 });
  try { await connectDB(); const result = await City.deleteOne({ $or: [{ slug: id }, { _id: id }] }); return result.deletedCount ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Destination not found' }, { status: 404 }); }
  catch { return NextResponse.json({ error: 'Unable to remove destination' }, { status: 500 }); }
}
