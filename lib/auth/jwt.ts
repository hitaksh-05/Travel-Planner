import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';

const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'globetrotter_jwt_access_secret_super_secure_key_2026_x99a';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'globetrotter_jwt_refresh_secret_super_secure_key_2026_z88b';

export const ACCESS_TOKEN_COOKIE = 'gt_access_token';
export const REFRESH_TOKEN_COOKIE = 'gt_refresh_token';

export interface TokenPayload {
  userId: string;
  email: string;
  name: string;
}

export function signAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

export function signRefreshToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_REFRESH_SECRET, {
    expiresIn: '7d',
  });
}

export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_ACCESS_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_REFRESH_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export function setAuthCookies(
  res: NextResponse,
  tokens: { accessToken: string; refreshToken: string }
): NextResponse {
  const isProd = process.env.NODE_ENV === 'production';

  // Set Access Token cookie (15 minutes)
  res.cookies.set(ACCESS_TOKEN_COOKIE, tokens.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 15 * 60, // 15 mins in seconds
  });

  // Set Refresh Token cookie (7 days)
  res.cookies.set(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
  });

  return res;
}

export function clearAuthCookies(res: NextResponse): NextResponse {
  const isProd = process.env.NODE_ENV === 'production';

  res.cookies.set(ACCESS_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });

  res.cookies.set(REFRESH_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });

  return res;
}
