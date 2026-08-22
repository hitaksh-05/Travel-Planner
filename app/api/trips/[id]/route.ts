import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/session';
import { getTripById, updateTrip, deleteTrip } from '@/lib/services/tripService';
import { UpdateTripSchema } from '@/lib/validation/schemas';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const user = await getAuthenticatedUser(req);

    const trip = await getTripById(id, user?.id);

    if (!trip) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      trip,
      isOwner: user ? trip.userId?.toString() === user.id : false,
    });
  } catch (error: any) {
    if (error.status === 403) {
      return NextResponse.json({ error: 'Forbidden. You do not have access to this trip.' }, { status: 403 });
    }
    console.error('GET /api/trips/[id] error:', error);
    return NextResponse.json({ error: 'Failed to fetch trip' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const user = await getAuthenticatedUser(req);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    const body = await req.json();
    const validation = UpdateTripSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid update parameters', details: validation.error.format() },
        { status: 400 }
      );
    }

    const updated = await updateTrip(id, user.id, validation.data as any);

    if (!updated) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      trip: updated,
    });
  } catch (error: any) {
    if (error.status === 403) {
      return NextResponse.json({ error: 'Forbidden. You cannot modify another user\'s trip.' }, { status: 403 });
    }
    console.error('PATCH /api/trips/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update trip' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const user = await getAuthenticatedUser(req);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    const success = await deleteTrip(id, user.id);

    if (!success) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Trip deleted successfully',
    });
  } catch (error: any) {
    if (error.status === 403) {
      return NextResponse.json({ error: 'Forbidden. You cannot delete another user\'s trip.' }, { status: 403 });
    }
    console.error('DELETE /api/trips/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete trip' }, { status: 500 });
  }
}
