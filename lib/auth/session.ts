import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  verifyAccessToken,
  verifyRefreshToken,
  TokenPayload,
} from './jwt';
import { connectDB } from '@/lib/db/mongoose';
import User, { IUser } from '@/models/User';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  profileImage: string;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  language: string;
  savedDestinations: { cityId: string; addedAt: Date }[];
}

export async function getAuthenticatedUser(
  req?: NextRequest
): Promise<AuthenticatedUser | null> {
  let accessToken: string | undefined;
  let refreshToken: string | undefined;

  // 1. Try reading from Request cookies / Headers if passed
  if (req) {
    accessToken = req.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
    refreshToken = req.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

    const authHeader = req.headers.get('authorization');
    if (!accessToken && authHeader?.startsWith('Bearer ')) {
      accessToken = authHeader.substring(7);
    }
  }

  // 2. Fallback to next/headers cookies()
  if (!accessToken && !refreshToken) {
    try {
      const cookieStore = await cookies();
      accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
      refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
    } catch {
      // In some route handler contexts next/headers might throw
    }
  }

  let payload: TokenPayload | null = null;

  if (accessToken) {
    payload = verifyAccessToken(accessToken);
  }

  // If access token invalid/expired, test refresh token
  if (!payload && refreshToken) {
    payload = verifyRefreshToken(refreshToken);
  }

  if (!payload || !payload.userId) {
    return null;
  }

  try {
    await connectDB();
    const user = await User.findById(payload.userId).lean();
    if (!user) {
      return null;
    }

    return {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      profileImage: user.profileImage || '',
      currency: user.currency || 'INR',
      language: user.language || 'en',
      savedDestinations: user.savedDestinations || [],
    };
  } catch (error) {
    console.error('getAuthenticatedUser DB error:', error);
    // In emergency DB offline scenario, return validated payload token info
    return {
      id: payload.userId,
      email: payload.email,
      name: payload.name,
      profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
      currency: 'INR',
      language: 'en',
      savedDestinations: [],
    };
  }
}
