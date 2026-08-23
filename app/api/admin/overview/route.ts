import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/session';
import { connectDB } from '@/lib/db/mongoose';
import User from '@/models/User';
import Trip from '@/models/Trip';
import City from '@/models/City';

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  try {
    await connectDB();
    const [totalUsers, totalTrips, upcomingTrips, completedTrips, users, trips, popular] = await Promise.all([
      User.countDocuments(),
      Trip.countDocuments(),
      Trip.countDocuments({ status: 'upcoming' }),
      Trip.countDocuments({ status: 'completed' }),
      User.find({}, 'name email role createdAt savedDestinations').sort({ createdAt: -1 }).limit(100).lean(),
      Trip.find({}, 'name userId startDate endDate budget status stops createdAt').sort({ createdAt: -1 }).limit(100).lean(),
      Trip.aggregate([{ $unwind: '$stops' }, { $group: { _id: '$stops.cityId', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 1 }]),
    ]);

    const cityId = popular[0]?._id;
    const mostPopular = cityId ? await City.findOne({ slug: cityId }, 'name country').lean() : null;
    const totalBudget = trips.reduce((sum, trip) => sum + (trip.budget || 0), 0);
    const savedDestinations = users.reduce((sum, user) => sum + (user.savedDestinations?.length || 0), 0);

    return NextResponse.json({
      success: true,
      kpis: { totalUsers, totalTrips, upcomingTrips, completedTrips, totalBudget, savedDestinations, mostPopularDestination: mostPopular?.name || cityId || 'None' },
      users,
      trips,
      database: 'connected',
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    return NextResponse.json({ error: 'Unable to load admin analytics' }, { status: 500 });
  }
}
