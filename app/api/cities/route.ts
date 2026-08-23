import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db/mongoose';
import City from '@/models/City';
import { SEED_CITIES } from '@/lib/seedData';
import { ensureDatabaseSeeded } from '@/lib/services/seedService';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q')?.toLowerCase() || '';
    const costIndex = searchParams.get('cost');
    const region = searchParams.get('region');

    try {
      await ensureDatabaseSeeded();
      await connectDB();

      const filter: any = {};
      if (query) {
        filter.$or = [
          { name: { $regex: query, $options: 'i' } },
          { country: { $regex: query, $options: 'i' } },
          { region: { $regex: query, $options: 'i' } },
        ];
      }
      if (costIndex && costIndex !== 'All') {
        filter.costIndex = costIndex;
      }
      if (region && region !== 'All') {
        filter.region = region;
      }

      const dbCities = await City.find(filter).sort({ popularity: -1 }).lean();

      if (dbCities && dbCities.length > 0) {
        const formatted = dbCities.filter((c) => Number.isFinite(c.latitude) && Number.isFinite(c.longitude)).map((c) => ({
          id: c.slug || c._id.toString(),
          name: c.name,
          country: c.country,
          region: c.region,
          description: c.description,
          image: c.image,
          costIndex: c.costIndex,
          dailyAvgCost: c.dailyAvgCost,
          popularity: c.popularity,
          lat: c.latitude,
          lng: c.longitude,
        }));
        return NextResponse.json({ success: true, cities: formatted });
      }
    } catch (dbErr) {
      console.warn('City query DB fallback to seed data:', dbErr);
    }

    // Seamless fallback to SEED_CITIES
    let filtered = SEED_CITIES;
    if (query) {
      filtered = filtered.filter(
        (c) =>
          c.name.toLowerCase().includes(query) ||
          c.country.toLowerCase().includes(query) ||
          c.region.toLowerCase().includes(query)
      );
    }
    if (costIndex && costIndex !== 'All') {
      filtered = filtered.filter((c) => c.costIndex === costIndex);
    }
    if (region && region !== 'All') {
      filtered = filtered.filter((c) => c.region === region);
    }

    return NextResponse.json({ success: true, cities: filtered });
  } catch (error) {
    console.error('GET /api/cities error:', error);
    return NextResponse.json({ error: 'Failed to fetch cities' }, { status: 500 });
  }
}
