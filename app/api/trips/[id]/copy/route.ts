import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/session';
import { copyTrip } from '@/lib/services/tripService';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const user = await getAuthenticatedUser(req);

    if (!user) {
      return NextResponse.json(
        { error: 'Please log in or create an account to copy this trip to your workspace.' },
        { status: 401 }
      );
    }

    const clonedTrip = await copyTrip(id, user.id);

    return NextResponse.json(
      {
        success: true,
        trip: clonedTrip,
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (error.status === 404) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }
    if (error.status === 403) {
      return NextResponse.json({ error: 'Cannot copy a private trip' }, { status: 403 });
    }
    console.error('POST /api/trips/[id]/copy error:', error);
    return NextResponse.json({ error: 'Failed to copy trip' }, { status: 500 });
  }
}
