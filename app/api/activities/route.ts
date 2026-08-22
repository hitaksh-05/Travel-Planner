import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db/mongoose';
import Activity from '@/models/Activity';
import { SEED_ACTIVITIES } from '@/lib/seedData';
import { ensureDatabaseSeeded } from '@/lib/services/seedService';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const cityId = searchParams.get('cityId');
    const category = searchParams.get('category');
    const query = searchParams.get('q')?.toLowerCase() || '';

    try {
      await ensureDatabaseSeeded();
      await connectDB();

      const filter: any = {};
      if (cityId && cityId !== 'all') {
        filter.cityId = cityId;
      }
      if (category && category !== 'All') {
        filter.category = category;
      }
      if (query) {
        filter.$or = [
          { name: { $regex: query, $options: 'i' } },
          { description: { $regex: query, $options: 'i' } },
        ];
      }

      const dbActs = await Activity.find(filter).sort({ rating: -1 }).lean();

      if (dbActs && dbActs.length > 0) {
        const formatted = dbActs.map((a) => ({
          id: a.slug || a._id.toString(),
          cityId: a.cityId,
          name: a.name,
          category: a.category,
          description: a.description,
          durationMinutes: a.durationMinutes,
          estimatedCost: a.cost,
          image: a.image,
          rating: a.rating,
        }));
        return NextResponse.json({ success: true, activities: formatted });
      }
    } catch (dbErr) {
      console.warn('Activities query DB fallback to seed:', dbErr);
    }

    // Fallback to SEED_ACTIVITIES
    let filtered = SEED_ACTIVITIES;
    if (cityId && cityId !== 'all') {
      filtered = filtered.filter((a) => a.cityId.toLowerCase() === cityId.toLowerCase());
    }
    if (category && category !== 'All') {
      filtered = filtered.filter((a) => a.category === category);
    }
    if (query) {
      filtered = filtered.filter(
        (a) =>
          a.name.toLowerCase().includes(query) ||
          a.description.toLowerCase().includes(query)
      );
    }

    return NextResponse.json({ success: true, activities: filtered });
  } catch (error) {
    console.error('GET /api/activities error:', error);
    return NextResponse.json({ error: 'Failed to fetch activities' }, { status: 500 });
  }
}
