import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/session';
import { connectDB } from '@/lib/db/mongoose';
import User from '@/models/User';
import { UpdateProfileSchema } from '@/lib/validation/schemas';

export async function PATCH(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    const body = await req.json();
    const validation = UpdateProfileSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid profile update parameters', details: validation.error.format() },
        { status: 400 }
      );
    }

    const profileUpdates = { ...validation.data };
    if (profileUpdates.savedDestinations) {
      const uniqueSaved = new Map(
        profileUpdates.savedDestinations.map((saved) => [saved.cityId, saved])
      );
      profileUpdates.savedDestinations = Array.from(uniqueSaved.values());
    }

    await connectDB();
    const updated = await User.findByIdAndUpdate(
      user.id,
      { $set: profileUpdates },
      { new: true }
    ).select('-passwordHash');

    if (!updated) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      user: {
        id: updated._id.toString(),
        name: updated.name,
        email: updated.email,
        profileImage: updated.profileImage,
        currency: updated.currency,
        language: updated.language,
        role: updated.role,
        savedItineraries: updated.savedItineraries || [],
        savedDestinations: updated.savedDestinations,
      },
    });
  } catch (error) {
    console.error('PATCH /api/user/profile error:', error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
