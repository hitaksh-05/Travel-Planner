import { NextResponse, type NextRequest } from 'next/server';
import { accountPage, isProtectedPage } from '@/lib/domain/pages';

/** The second is the name in production. */
const SESSION_COOKIES = ['better-auth.session_token', '__Secure-better-auth.session_token'];

/**
 * Saves visitors a detour: protected pages lead straight to login. It only sees
 * whether there is a cookie, so it protects nothing. Every route and page checks
 * the session itself.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  if (isUnreadable(pathname)) {
    // Next.js would answer these with a bare 500.
    if (pathname.startsWith('/api/')) {
      const error = { code: 'NOT_FOUND', ref: crypto.randomUUID() };
      return NextResponse.json({ error }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.rewrite(new URL('/_not-found', request.url), { status: 404 });
  }
  if (isProtectedPage(pathname) && !SESSION_COOKIES.some((name) => request.cookies.get(name)?.value)) {
    return NextResponse.redirect(new URL(accountPage('/login', pathname + search), request.url));
  }
  return NextResponse.next();
}

/** An address such as `/shared/%ff`, which is not valid text. */
function isUnreadable(pathname: string): boolean {
  try {
    decodeURIComponent(pathname);
    return false;
  } catch {
    return true;
  }
}

export const config = {
  // Everything with a changing part in its address, and the protected pages. A test compares them with `PROTECTED_PAGES`.
  matcher: [
    '/dashboard/:path*',
    '/trips/:path*',
    '/profile/:path*',
    '/admin/:path*',
    '/shared/:path*',
    '/itineraries/:path*',
    '/api/:path*',
  ],
};
