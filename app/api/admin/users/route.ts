import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/session';
import { connectDB } from '@/lib/db/mongoose';
import User from '@/models/User';
import { z } from 'zod';

const RoleSchema = z.object({ role: z.enum(['user', 'admin']) });

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    await connectDB();
    const query = req.nextUrl.searchParams.get('q')?.trim();
    const filter = query ? { $or: [{ name: { $regex: query, $options: 'i' } }, { email: { $regex: query, $options: 'i' } }] } : {};
    const users = await User.find(filter, 'name email role createdAt savedDestinations').sort({ createdAt: -1 }).limit(100).lean();
    return NextResponse.json({ success: true, users });
  } catch {
    return NextResponse.json({ error: 'Unable to load users' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const userId = req.nextUrl.searchParams.get('id');
  const parsed = RoleSchema.safeParse(await req.json());
  if (!userId || !parsed.success) return NextResponse.json({ error: 'Invalid user update' }, { status: 400 });
  if (userId === admin.id && parsed.data.role !== 'admin') return NextResponse.json({ error: 'You cannot remove your own admin access' }, { status: 400 });
  try {
    await connectDB();
    const user = await User.findByIdAndUpdate(userId, { role: parsed.data.role }, { new: true }).select('name email role createdAt savedDestinations').lean();
    return user ? NextResponse.json({ success: true, user }) : NextResponse.json({ error: 'User not found' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'Unable to update user' }, { status: 500 });
  }
}
