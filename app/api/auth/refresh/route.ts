import { NextRequest, NextResponse } from 'next/server';
import {
  REFRESH_TOKEN_COOKIE,
  verifyRefreshToken,
  signAccessToken,
  signRefreshToken,
  setAuthCookies,
  clearAuthCookies,
} from '@/lib/auth/jwt';
import { connectDB } from '@/lib/db/mongoose';
import User from '@/models/User';

export async function POST(req: NextRequest) {
  try {
    const refreshToken = req.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

    if (!refreshToken) {
      const response = NextResponse.json({ error: 'No refresh token provided' }, { status: 401 });
      return clearAuthCookies(response);
    }

    const payload = verifyRefreshToken(refreshToken);
    if (!payload || !payload.userId) {
      const response = NextResponse.json({ error: 'Invalid or expired refresh token' }, { status: 401 });
      return clearAuthCookies(response);
    }

    await connectDB();
    const user = await User.findById(payload.userId);
    if (!user) {
      const response = NextResponse.json({ error: 'User no longer exists' }, { status: 401 });
      return clearAuthCookies(response);
    }

    const newPayload = {
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
    };

    const newAccessToken = signAccessToken(newPayload);
    const newRefreshToken = signRefreshToken(newPayload);

    const response = NextResponse.json({
      success: true,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        profileImage: user.profileImage,
        currency: user.currency,
        language: user.language,
        role: user.role,
        savedItineraries: user.savedItineraries || [],
      },
    });

    return setAuthCookies(response, {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    const response = NextResponse.json({ error: 'Failed to refresh token' }, { status: 500 });
    return clearAuthCookies(response);
  }
}
