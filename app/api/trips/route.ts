import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/session';
import { getUserTrips, createTrip } from '@/lib/services/tripService';
import { CreateTripSchema } from '@/lib/validation/schemas';
import { ensureDatabaseSeeded } from '@/lib/services/seedService';

export async function GET(req: NextRequest) {
  try {
    await ensureDatabaseSeeded();
    const user = await getAuthenticatedUser(req);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    const trips = await getUserTrips(user.id);
    return NextResponse.json({
      success: true,
      trips,
    });
  } catch (error) {
    console.error('GET /api/trips error:', error);
    return NextResponse.json({ error: 'Failed to fetch trips' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    const body = await req.json();
    const validation = CreateTripSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid trip parameters', details: validation.error.format() },
        { status: 400 }
      );
    }

    const newTrip = await createTrip(user.id, validation.data as any);

    return NextResponse.json(
      {
        success: true,
        trip: newTrip,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/trips error:', error);
    return NextResponse.json({ error: 'Failed to create trip' }, { status: 500 });
  }
}
