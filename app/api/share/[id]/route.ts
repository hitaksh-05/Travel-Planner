import { NextRequest, NextResponse } from 'next/server';
import { getTripByPublicId } from '@/lib/services/tripService';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;

    const trip = await getTripByPublicId(id);

    if (!trip || !trip.isPublic) {
      return NextResponse.json(
        { error: 'Trip not found or is private.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      trip,
    });
  } catch (error) {
    console.error('GET /api/share/[id] error:', error);
    return NextResponse.json({ error: 'Failed to fetch public trip' }, { status: 500 });
  }
}
