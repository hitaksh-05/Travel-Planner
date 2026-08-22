import { connectDB } from '@/lib/db/mongoose';
import Trip, { ITrip } from '@/models/Trip';
import mongoose from 'mongoose';

export async function getUserTrips(userId: string): Promise<ITrip[]> {
  await connectDB();
  const trips = await Trip.find({
    $or: [{ userId: new mongoose.Types.ObjectId(userId) }, { userId: userId }],
  })
    .sort({ updatedAt: -1 })
    .lean();

  return trips as unknown as ITrip[];
}

export async function getTripById(tripId: string, userId?: string): Promise<ITrip | null> {
  await connectDB();
  let trip: any = null;

  if (mongoose.Types.ObjectId.isValid(tripId)) {
    trip = await Trip.findById(tripId).lean();
  } else {
    trip = await Trip.findOne({
      $or: [{ _id: tripId }, { publicId: tripId }],
    }).lean();
  }

  if (!trip) return null;

  // Authorization check: if not public, caller must be owner
  const ownerId = trip.userId?.toString();
  if (!trip.isPublic && (!userId || ownerId !== userId)) {
    const error = new Error('Unauthorized access to this trip');
    (error as any).status = 403;
    throw error;
  }

  return trip as ITrip;
}

export async function getTripByPublicId(publicId: string): Promise<ITrip | null> {
  await connectDB();
  const trip = await Trip.findOne({
    $or: [{ publicId }, { _id: mongoose.Types.ObjectId.isValid(publicId) ? publicId : undefined }],
    isPublic: true,
  }).lean();

  return trip as unknown as ITrip;
}

export async function createTrip(
  userId: string,
  tripData: Partial<ITrip>
): Promise<ITrip> {
  await connectDB();

  const publicId = `trip-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  const newTrip = await Trip.create({
    userId: mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : userId,
    name: tripData.name || 'New Dream Trip',
    description: tripData.description || 'Personal multi-city itinerary.',
    coverImage:
      tripData.coverImage ||
      'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80',
    startDate: tripData.startDate || new Date().toISOString().split('T')[0],
    endDate: tripData.endDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    budget: tripData.budget || 50000,
    status: tripData.status || 'upcoming',
    isPublic: tripData.isPublic ?? false,
    publicId,
    stops: tripData.stops || [],
    activities: tripData.activities || [],
    customExpenses: tripData.customExpenses || [],
  });

  return newTrip.toObject() as ITrip;
}

export async function updateTrip(
  tripId: string,
  userId: string,
  updates: Partial<ITrip>
): Promise<ITrip | null> {
  await connectDB();

  const query = mongoose.Types.ObjectId.isValid(tripId) ? { _id: tripId } : { _id: tripId };
  const existing = await Trip.findOne(query);

  if (!existing) return null;

  // Strict ownership check
  if (existing.userId.toString() !== userId) {
    const error = new Error('You do not have permission to modify this trip');
    (error as any).status = 403;
    throw error;
  }

  // If making public and no publicId exists, generate one
  if (updates.isPublic && !existing.publicId) {
    updates.publicId = `share-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  }

  Object.assign(existing, updates);
  await existing.save();

  return existing.toObject() as ITrip;
}

export async function deleteTrip(tripId: string, userId: string): Promise<boolean> {
  await connectDB();

  const query = mongoose.Types.ObjectId.isValid(tripId) ? { _id: tripId } : { _id: tripId };
  const existing = await Trip.findOne(query);

  if (!existing) return false;

  if (existing.userId.toString() !== userId) {
    const error = new Error('You do not have permission to delete this trip');
    (error as any).status = 403;
    throw error;
  }

  await Trip.deleteOne(query);
  return true;
}

export async function copyTrip(tripIdOrPublicId: string, targetUserId: string): Promise<ITrip> {
  await connectDB();

  let sourceTrip: any = null;
  if (mongoose.Types.ObjectId.isValid(tripIdOrPublicId)) {
    sourceTrip = await Trip.findById(tripIdOrPublicId).lean();
  } else {
    sourceTrip = await Trip.findOne({ publicId: tripIdOrPublicId }).lean();
  }

  if (!sourceTrip) {
    const error = new Error('Trip not found');
    (error as any).status = 404;
    throw error;
  }

  // Must be public or owned by user
  if (!sourceTrip.isPublic && sourceTrip.userId?.toString() !== targetUserId) {
    const error = new Error('Cannot copy private trip');
    (error as any).status = 403;
    throw error;
  }

  const newPublicId = `trip-copy-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  const cloned = await Trip.create({
    userId: mongoose.Types.ObjectId.isValid(targetUserId)
      ? new mongoose.Types.ObjectId(targetUserId)
      : targetUserId,
    name: `${sourceTrip.name} (Copy)`,
    description: sourceTrip.description,
    coverImage: sourceTrip.coverImage,
    startDate: sourceTrip.startDate,
    endDate: sourceTrip.endDate,
    budget: sourceTrip.budget,
    status: 'upcoming',
    isPublic: false,
    publicId: newPublicId,
    stops: (sourceTrip.stops || []).map((s: any) => ({
      id: `stop-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      cityId: s.cityId,
      order: s.order,
      startDate: s.startDate,
      endDate: s.endDate,
      durationDays: s.durationDays,
    })),
    activities: (sourceTrip.activities || []).map((a: any) => ({
      id: `tact-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      activityId: a.activityId,
      customName: a.customName,
      stopId: a.stopId,
      dayIndex: a.dayIndex,
      timeSlot: a.timeSlot,
      durationMinutes: a.durationMinutes,
      cost: a.cost,
      category: a.category,
      completed: false,
      notes: a.notes,
    })),
    customExpenses: (sourceTrip.customExpenses || []).map((e: any) => ({
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      title: e.title,
      category: e.category,
      amount: e.amount,
      date: e.date,
    })),
  });

  return cloned.toObject() as ITrip;
}
