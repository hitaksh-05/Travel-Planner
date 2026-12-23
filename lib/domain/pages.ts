import { safeReturnTo } from './returnTo';

/** Pages that are only for people who are logged in, with everything below them. */
export const PROTECTED_PAGES = ['/dashboard', '/trips', '/profile', '/admin'] as const;

export function isProtectedPage(path: string): boolean {
  return PROTECTED_PAGES.some((page) => path === page || path.startsWith(`${page}/`));
}

/** Where people go after logging in when nothing else was asked for. */
export const HOME_PAGE = '/dashboard';

/** An account page that passes on where to go afterwards. An unsafe address is left out. */
export function accountPage(page: '/login' | '/signup' | '/forgot-password', returnTo: string | null): string {
  const path = safeReturnTo(returnTo);
  return path ? `${page}?${new URLSearchParams({ returnTo: path })}` : page;
}
