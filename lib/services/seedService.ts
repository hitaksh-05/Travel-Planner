import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/db/mongoose';
import User from '@/models/User';
import City from '@/models/City';
import Activity from '@/models/Activity';
import { SEED_CITIES, SEED_ACTIVITIES } from '@/lib/seedData';

export async function ensureDatabaseSeeded() {
  try {
    await connectDB();

    // 1. Seed Cities if collection is empty
    const cityCount = await City.countDocuments();
    if (cityCount === 0) {
      console.log('Seeding cities into MongoDB...');
      const cityDocs = SEED_CITIES.map((c) => ({
        slug: c.id,
        name: c.name,
        country: c.country,
        region: c.region,
        description: c.description,
        image: c.image,
        costIndex: c.costIndex,
        dailyAvgCost: c.dailyAvgCost,
        popularity: c.popularity,
        latitude: c.lat,
        longitude: c.lng,
      }));
      await City.insertMany(cityDocs);
    }

    // 2. Seed Activities if collection is empty
    const activityCount = await Activity.countDocuments();
    if (activityCount === 0) {
      console.log('Seeding activities into MongoDB...');
      const actDocs = SEED_ACTIVITIES.map((a) => ({
        slug: a.id,
        cityId: a.cityId,
        name: a.name,
        category: a.category,
        description: a.description,
        durationMinutes: a.durationMinutes,
        cost: a.estimatedCost,
        image: a.image,
        rating: a.rating,
      }));
      await Activity.insertMany(actDocs);
    }

    // 3. Ensure Demo User exists
    let demoUser = await User.findOne({ email: 'alex.morgan@globetrotter.io' });
    if (!demoUser) {
      console.log('Creating demo user account...');
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash('demo123456', salt);

      demoUser = await User.create({
        name: 'Alex Morgan',
        email: 'alex.morgan@globetrotter.io',
        passwordHash,
        profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
        language: 'en',
        currency: 'INR',
        savedDestinations: [
          { cityId: 'paris', addedAt: new Date() },
          { cityId: 'tokyo', addedAt: new Date() },
        ],
      });
    }

    return { success: true };
  } catch (error) {
    console.warn('ensureDatabaseSeeded warning:', (error as Error).message);
    return { success: false, error: (error as Error).message };
  }
}
