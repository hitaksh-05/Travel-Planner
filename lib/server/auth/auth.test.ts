import { and, eq, sql } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/auth/[...all]/route';
import { GET as getMe } from '@/app/api/v1/me/route';
import { POST as deleteMe } from '@/app/api/v1/me/delete/route';
import type { Db } from '../db/client';
import {
  accounts,
  cities,
  emailUsage,
  expenses,
  itineraries,
  plannedActivities,
  savedCities,
  savedItineraries,
  sessions,
  stops,
  tripMembers,
  trips,
  users,
  verifications,
} from '../db/schema';
import * as background from '../background';
import * as mailer from '../mail/mailer';
import type { Mail } from '../mail/mailer';
import { callRoute, testDb } from '../testing';
import { POST as chooseLanguage } from '@/app/api/v1/language/route';
import { makeAdmin } from './admin';
import { createAuth } from './betterAuth';

let db: Db;
let mail: Mail[];
let reset: () => Promise<void>;
beforeAll(async () => {
  ({ db, mail, reset } = await testDb());
});
beforeEach(() => reset());
const removeTrigger = () => db.execute(sql`drop function if exists app.test_trigger cascade`);
afterEach(removeTrigger);

/** Makes the database run `body` before every such change of a table. */
async function onChange(event: 'insert' | 'update' | 'delete', table: string, body: string): Promise<void> {
  await db.execute(sql.raw(`
    create function app.test_trigger() returns trigger language plpgsql as
      $$ begin ${body}; if tg_op = 'DELETE' then return old; end if; return new; end $$;
    create trigger test_trigger before ${event} on app.${table} for each row execute function app.test_trigger()`));
}

/** Runs `meanwhile` while `work` is held up just before it changes `table`. */
async function during<T>(
  event: 'insert' | 'update',
  table: string,
  work: () => Promise<T>,
  meanwhile: () => Promise<void>,
): Promise<T> {
  await onChange(event, table, 'perform pg_advisory_xact_lock(42)');
  const holder = await db.$client.connect();
  try {
    await holder.query('select pg_advisory_lock(42)');
    const result = work();
    const isWaiting = `select 1 from pg_locks where locktype = 'advisory' and objid = 42 and not granted`;
    while ((await holder.query(isWaiting)).rowCount === 0) await new Promise((resolve) => setTimeout(resolve, 5));
    await meanwhile();
    await holder.query('select pg_advisory_unlock(42)');
    return await result;
  } finally {
    await holder.query('select pg_advisory_unlock_all()');
    holder.release();
  }
}

const EMAIL = 'ana@example.test';
const PASSWORD = 'correct horse 1';
const ana = { name: 'Ana', email: EMAIL, password: PASSWORD };

type Options = { cookie?: string; address?: string; origin?: string | null; language?: string };
const post = (path: string, body: unknown = {}, options: Options = {}) =>
  callRoute(POST, { body, params: { all: path.split('/') as never }, ...options });

/** What a browser would send back. */
const jar = (cookies: string[]) => cookies.map((cookie) => cookie.split(';')[0]).join('; ');

async function signUp(details: Record<string, unknown> = {}): Promise<string> {
  const { status, cookies } = await post('sign-up/email', { ...ana, ...details });
  expect(status).toBe(200);
  return jar(cookies);
}
const logIn = (password = PASSWORD, options: Options = {}) => post('sign-in/email', { email: EMAIL, password }, options);
const me = async (cookie: string) => callRoute(getMe, { cookie });

function link(sent: Mail): URL {
  const [url] = sent.text.match(/https?:\S+/) ?? [];
  if (!url) throw new Error('No link in the email.');
  expect(sent.html).toContain(url.replaceAll('&', '&amp;'));
  return new URL(url);
}
const token = (sent: Mail) => new URLSearchParams(link(sent).hash.slice(1)).get('token')!;
const confirm = (sent: Mail) => post('verify-email', { token: token(sent) });

const changeEmail = (cookie: string, email: string, password = PASSWORD) =>
  post('change-email', { email, password }, { cookie });
const sentTo = (address: string) => mail.filter(({ to }) => to === address);

const issues = (json: { error: { details: { issues: unknown } } }) => json.error.details.issues;

describe('signing up', () => {
  it('logs in at once and sends one email, whose link confirms the address', async () => {
    const { status, json, cookies } = await post('sign-up/email', { ...ana, email: ' Ana@Example.test ' });
    expect(status).toBe(200);
    expect(json).toEqual({
      me: {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        name: 'Ana',
        email: EMAIL,
        emailConfirmed: false,
        currency: 'INR',
        role: 'user',
        photoUrl: null,
        savedCityKeys: [],
        savedItineraryKeys: [],
      },
      emailSent: true,
    });
    expect((await me(jar(cookies))).json).toEqual(json.me);

    expect(mail).toHaveLength(1);
    expect(mail[0].to).toBe(EMAIL);
    expect(link(mail[0]).origin + link(mail[0]).pathname).toBe('http://localhost:3000/confirm-email');
    expect((await confirm(mail[0])).status).toBe(200);
    expect((await me(jar(cookies))).json.emailConfirmed).toBe(true);
    // Pressing twice is not an error.
    expect((await confirm(mail[0])).status).toBe(200);
  });

  it.each([
    ['x'.repeat(7), 'too_small'],
    ['x'.repeat(129), 'too_big'],
    ['😀'.repeat(7), 'too_small'],
    ['password123', 'too_common'],
    ['PassWord123', 'too_common'],
  ])('refuses the password %s', async (password, code) => {
    const { status, json } = await post('sign-up/email', { ...ana, password });
    expect(status).toBe(400);
    expect(issues(json)).toEqual([{ path: 'password', code }]);
    expect(await db.$count(users)).toBe(0);
  });

  it.each([
    ['Ana\nBen', 'line_break'],
    ['Ana\u2028Ben', 'line_break'],
    ['\u200b\u3164', 'invisible'],
    ['x'.repeat(101), 'too_big'],
  ])('refuses the name %j', async (name, code) => {
    const { status, json } = await post('sign-up/email', { ...ana, name });
    expect(status).toBe(400);
    expect(issues(json)).toEqual([{ path: 'name', code }]);
    expect(await db.$count(users)).toBe(0);
  });

  it.each(['qzvjxkwb', 'x'.repeat(128), '😀'.repeat(128)])('accepts the password %s', async (password) => {
    await signUp({ password });
    expect((await logIn(password)).status).toBe(200);
  });

  it('says when the address is taken, in any case, and also when two people press at once', async () => {
    await signUp();
    const again = await post('sign-up/email', { ...ana, email: 'ANA@example.test' });
    expect([again.status, again.json.error.code]).toEqual([409, 'EMAIL_TAKEN']);

    const both = await Promise.all([1, 2, 3].map(() => post('sign-up/email', { ...ana, email: 'b@example.test' })));
    expect(both.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
  });

  it('does not let anyone choose their role or skip confirmation', async () => {
    for (const extra of [{ role: 'admin' }, { emailVerified: true }, { image: 'http://x.test' }]) {
      expect((await post('sign-up/email', { ...ana, ...extra })).status).toBe(400);
    }
  });

  it('keeps the name out of the email, so that nobody can send text to strangers', async () => {
    await signUp({ name: 'Visit evil.example' });
    expect(JSON.stringify(mail)).not.toContain('evil');
  });

  it('succeeds without its email when the mail server fails, and logs no address', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(mailer.getMailer).mockReturnValueOnce({ send: () => Promise.reject(new Error('down')) });
    const { status, json } = await post('sign-up/email', ana);
    expect(status).toBe(200);
    expect(json.emailSent).toBe(false);
    expect(log.mock.calls.flat().join()).toContain('confirmation_not_sent');
    expect(log.mock.calls.flat().join()).not.toContain(EMAIL);
    log.mockRestore();
  });

  it('keeps secrets of emailed links out of what is sent to the server, and so out of its logs', async () => {
    const cookie = await signUp({ returnTo: '/trips' });
    await post('request-password-reset', { email: EMAIL, returnTo: '/trips' });
    await changeEmail(cookie, 'new@example.test');
    const links = mail.filter(({ text }) => text.includes('http')).map(link);
    expect(links.map(({ pathname, search }) => pathname + search)).toEqual([
      '/confirm-email?returnTo=%2Ftrips',
      '/reset-password?returnTo=%2Ftrips',
      '/confirm-email',
    ]);
    for (const { hash } of links) expect(hash).toMatch(/^#token=[\w%.~-]{20,}$/);
  });

  it('puts the page to return to in the link, but only one on this site', async () => {
    await signUp({ returnTo: '/shared/abc?x=1&y=2' });
    expect(link(mail[0]).searchParams.get('returnTo')).toBe('/shared/abc?x=1&y=2');
    for (const returnTo of ['https://evil.example', '//evil.example', '/\\evil.example']) {
      expect((await post('sign-up/email', { ...ana, email: 'b@example.test', returnTo })).status).toBe(400);
    }
  });
});

describe('sessions', () => {
  it('uses http-only, same-site cookies that last 30 days, and secure ones in production', async () => {
    const { cookies } = await post('sign-up/email', ana);
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/HttpOnly/i);
    expect(cookies[0]).toMatch(/SameSite=Lax/i);
    expect(cookies[0]).toMatch(/Max-Age=2592000/i);

    vi.stubEnv('NODE_ENV', 'production');
    const { sessionToken } = (await createAuth().$context).authCookies;
    vi.unstubAllEnvs();
    expect(sessionToken.name).toBe('__Secure-better-auth.session_token');
    expect(sessionToken.attributes).toMatchObject({ secure: true, httpOnly: true, sameSite: 'lax' });
  });

  it('never sends the session token in a body', async () => {
    const { json, cookies } = await post('sign-up/email', ana);
    const [secret] = decodeURIComponent(cookies[0].split('=')[1]).split('.');
    expect(secret.length).toBeGreaterThan(20);
    expect(JSON.stringify(json)).not.toContain(secret);
    expect(JSON.stringify((await logIn()).json)).not.toContain('token');
  });

  it('defect 12: a cookie copied before logout is refused after it', async () => {
    const copied = await signUp();
    expect((await me(copied)).status).toBe(200);
    const { status, cookies } = await post('sign-out', {}, { cookie: copied });
    expect(status).toBe(200);
    expect(cookies.join()).toMatch(/Max-Age=0/i);
    expect((await me(copied)).status).toBe(401);
    // Logging out again, or without a cookie, is fine.
    expect((await post('sign-out', {}, { cookie: copied })).status).toBe(200);
    expect((await post('sign-out')).status).toBe(200);
  });

  it('does not claim to have logged out when the session could not be ended', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cookie = await signUp();
    await onChange('delete', 'sessions', `raise exception 'broken'`);
    const { status, cookies } = await post('sign-out', {}, { cookie });
    expect(status).toBe(500);
    expect(cookies).toEqual([]);
    expect((await me(cookie)).status).toBe(200);
    log.mockRestore();
  });

  it('refuses changed cookies', async () => {
    const cookie = await signUp();
    expect((await me(cookie.replace(/=./, '=!'))).status).toBe(401);
    expect((await me(`${cookie}x`)).status).toBe(401);
  });

  it('renews the session and its cookie with use, at most once a day', async () => {
    const cookie = await signUp();
    expect((await me(cookie)).cookies).toEqual([]);
    await db.update(sessions).set({ expiresAt: sql`now() + interval '2 days'` });
    expect((await me(cookie)).cookies.join()).toMatch(/Max-Age=2592000/i);
    const [{ expiresAt }] = await db.select().from(sessions);
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });

  it('refuses a session that has run out', async () => {
    const cookie = await signUp();
    await db.update(sessions).set({ expiresAt: sql`now() - interval '1 second'` });
    expect((await me(cookie)).status).toBe(401);
  });
});

describe('what is kept about a login', () => {
  it('never says which browser or address it came from', async () => {
    const check = async (count: number) => {
      const rows = await db.select().from(sessions);
      expect(rows.map(({ userAgent, ipAddress }) => [userAgent, ipAddress])).toEqual(Array(count).fill([null, null]));
    };
    const address = '192.0.2.7';
    let cookie = jar((await post('sign-up/email', ana, { address })).cookies);
    await check(1);
    expect((await logIn(PASSWORD, { address })).status).toBe(200);
    await check(2);
    const passwords = { currentPassword: PASSWORD, newPassword: 'a new password 2' };
    const changed = await post('change-password', passwords, { cookie, address });
    expect(changed.status).toBe(200);
    cookie = jar(changed.cookies);
    await check(1);
    expect((await changeEmail(cookie, 'new@example.test', 'a new password 2')).status).toBe(200);
    expect((await confirm(mail.at(-1)!)).status).toBe(200);
    expect((await me(cookie)).json.email).toBe('new@example.test');
    await check(1);
    await post('request-password-reset', { email: 'new@example.test' }, { address });
    const reset = { token: token(mail.at(-1)!), password: 'a third password 3' };
    expect((await post('reset-password', reset, { address })).status).toBe(200);
    await check(0);
    await post('sign-in/email', { email: 'new@example.test', password: 'a third password 3' }, { address });
    await check(1);
  });
});

describe('logging in', () => {
  it('fails identically for an unknown address and a wrong password', async () => {
    await signUp();
    const wrong = await logIn('wrong password');
    const unknown = await post('sign-in/email', { email: 'nobody@example.test', password: 'wrong password' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    for (const { json } of [wrong, unknown]) {
      expect(json).toEqual({ error: { code: 'LOGIN_FAILED', ref: expect.any(String) } });
    }
  });

  it('defect 10: refuses the 11th attempt for one account, even from other addresses', async () => {
    await signUp();
    for (let i = 0; i < 10; i++) {
      expect((await logIn('wrong password', { address: `192.0.2.${i}` })).status).toBe(401);
    }
    const { status, json } = await logIn(PASSWORD, { address: '192.0.2.99' });
    expect([status, json.error.code]).toEqual([429, 'RATE_LIMITED']);
    // Unknown accounts are limited in the same way.
    const guess = () => post('sign-in/email', { email: 'nobody@example.test', password: 'x' });
    for (let i = 0; i < 10; i++) expect((await guess()).status).toBe(401);
    expect((await guess()).status).toBe(429);
  });

  it('refuses the 31st attempt from one address', async () => {
    const attempt = (i: number, address: string) =>
      post('sign-in/email', { email: `p${i}@example.test`, password: 'x' }, { address });
    for (let i = 0; i < 30; i++) expect((await attempt(i, '192.0.2.1')).status).toBe(401);
    expect((await attempt(30, '192.0.2.1')).status).toBe(429);
    expect((await attempt(30, '192.0.2.2')).status).toBe(401);
  });
});

describe('resetting a password', () => {
  const request = (email = EMAIL) => post('request-password-reset', { email });
  const use = (sent: Mail, password = 'a new password 2') => post('reset-password', { token: token(sent), password });

  it('defect 9: replies identically for unknown addresses', async () => {
    await signUp();
    mail.length = 0;
    const replies = [await request(), await request('nobody@example.test')];
    for (const reply of replies) expect(reply).toEqual({ status: 200, json: null, cookies: [] });
    expect(mail.map(({ to }) => to)).toEqual([EMAIL]);
  });

  it('defect 9: replies identically when the email cannot be sent, and at the limit', async () => {
    await signUp();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(mailer.getMailer).mockReturnValueOnce({ send: () => Promise.reject(new Error('down')) });
    for (const email of [EMAIL, 'nobody@example.test']) {
      // The account has had its sign-up email too, so its emails run out before its requests do.
      for (let i = 0; i < 5; i++) expect((await request(email)).status).toBe(200);
      expect((await request(email)).status).toBe(429);
    }
    expect(log).toHaveBeenCalled();
    expect(log.mock.calls.flat().join()).not.toContain(EMAIL);
    log.mockRestore();

    await db.update(emailUsage).set({ count: 400 });
    for (const email of ['c@example.test', 'nobody2@example.test']) {
      expect((await request(email)).json.error.code).toBe('EMAIL_QUOTA');
    }
  });

  it('defect 9: does nothing before the reply that depends on the account', async () => {
    await signUp();
    mail.length = 0;
    const work: (() => Promise<void>)[] = [];
    vi.mocked(background.afterReply).mockImplementation((later) => void work.push(later));
    const rows = await db.$count(verifications);
    await request('nobody@example.test');
    await request();
    expect(work).toHaveLength(2);
    expect(mail).toEqual([]);
    expect(await db.$count(verifications)).toBe(rows);
    for (const later of work) await later();
    expect(mail.map(({ to }) => to)).toEqual([EMAIL]);
  });

  it('ends a login with the old password that overlaps it', async () => {
    await signUp();
    mail.length = 0;
    await request();
    await request();
    // The reset happens after the old password was accepted, before the session exists.
    const late = await during('insert', 'sessions', () => logIn(), async () => {
      expect((await use(mail[0])).status).toBe(200);
    });
    expect([late.status, late.json.error?.code, late.cookies]).toEqual([401, 'LOGIN_FAILED', []]);
    expect(await db.$count(sessions)).toBe(0);
  });

  it('ends a login that finishes while the reset is being stored', async () => {
    await signUp();
    mail.length = 0;
    await request();
    let cookie = '';
    await during('update', 'accounts', () => use(mail[0]), async () => {
      cookie = jar((await logIn()).cookies);
    });
    expect((await me(cookie)).status).toBe(401);
  });

  it('sets the password once and ends all sessions', async () => {
    const cookies = [await signUp(), jar((await logIn()).cookies)];
    mail.length = 0;
    await request();
    expect(link(mail[0]).pathname).toBe('/reset-password');
    expect(JSON.stringify(await db.select().from(verifications))).not.toContain(token(mail[0]));

    // A refused password does not use up the link.
    expect(issues((await use(mail[0], 'password123')).json)).toEqual([{ path: 'password', code: 'too_common' }]);
    const attempts = await Promise.all([use(mail[0]), use(mail[0])]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 400]);
    for (const cookie of cookies) expect((await me(cookie)).status).toBe(401);
    expect((await logIn()).status).toBe(401);
    expect((await logIn('a new password 2')).status).toBe(200);

    expect((await use(mail[0])).json.error.code).toBe('LINK_INVALID');
  });

  it('works for almost an hour, not longer', async () => {
    await signUp();
    mail.length = 0;
    await request();
    await request();
    const age = (minutes: number) =>
      db.update(verifications).set({ expiresAt: sql`${verifications.expiresAt} - make_interval(mins => ${minutes})` });
    await age(61);
    expect((await use(mail[0])).json.error.code).toBe('LINK_INVALID');
    await request();
    await age(59);
    expect((await use(mail[2])).status).toBe(200);
  });

  it('withdraws other reset links and pending changes of address', async () => {
    const thief = await signUp();
    mail.length = 0;
    await changeEmail(thief, 'thief@example.test');
    await request();
    await request();
    const [, change, first, second] = mail;
    expect((await use(second)).status).toBe(200);
    expect((await use(first)).json.error.code).toBe('LINK_INVALID');
    expect((await confirm(change)).json.error.code).toBe('LINK_INVALID');
    expect(await db.$count(users, eq(users.email, EMAIL))).toBe(1);
  });
});

describe('a pending change of address', () => {
  it('dies with the old password even when the clean-up fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const thief = await signUp();
    await changeEmail(thief, 'thief@example.test');
    const change = mail.at(-1)!;
    await post('request-password-reset', { email: EMAIL });
    const resetToken = token(mail.at(-1)!);
    await onChange('delete', 'verifications', `if old.identifier like 'confirm%' then raise exception 'broken'; end if`);
    const done = await post('reset-password', { token: resetToken, password: 'a new password 2' });
    expect(done.status).toBe(200);
    expect((await logIn('a new password 2')).status).toBe(200);
    await removeTrigger();
    expect((await confirm(change)).json.error?.code).toBe('LINK_INVALID');
    expect(await db.$count(users, eq(users.email, EMAIL))).toBe(1);
    log.mockRestore();
  });
});

describe('changing a password', () => {
  const change = (cookie: string, currentPassword: string, newPassword = 'a new password 2') =>
    post('change-password', { currentPassword, newPassword }, { cookie });

  it('needs the current one, and ends the other sessions', async () => {
    const other = await signUp();
    const cookie = jar((await logIn()).cookies);
    expect((await change(cookie, 'wrong password')).json.error.code).toBe('WRONG_PASSWORD');
    expect((await change(cookie, PASSWORD, 'short')).status).toBe(400);
    expect((await me(other)).status).toBe(200);

    const { status, cookies } = await change(cookie, PASSWORD);
    expect(status).toBe(200);
    expect((await me(other)).status).toBe(401);
    expect((await me(jar(cookies))).status).toBe(200);
    expect((await logIn()).status).toBe(401);
    expect((await logIn('a new password 2')).status).toBe(200);
    expect((await change('', PASSWORD)).status).toBe(401);
  });

  it('ends a login that finishes while the change is being stored', async () => {
    const cookie = await signUp();
    let late = '';
    const { cookies } = await during('update', 'accounts', () => change(cookie, PASSWORD), async () => {
      late = jar((await logIn()).cookies);
    });
    expect((await me(late)).status).toBe(401);
    expect((await me(jar(cookies))).status).toBe(200);
  });

  it('cannot be used to guess the password', async () => {
    const cookie = await signUp();
    for (let i = 0; i < 10; i++) expect((await change(cookie, 'wrong password')).status).toBe(403);
    expect((await change(cookie, PASSWORD)).status).toBe(429);
    expect((await callRoute(deleteMe, { cookie, body: { password: PASSWORD } })).status).toBe(429);
  });
});

describe('changing an email address', () => {
  const change = changeEmail;

  it('happens only when the new address is confirmed', async () => {
    const cookie = await signUp();
    mail.length = 0;
    expect((await change(cookie, 'New@example.test')).status).toBe(200);
    expect(mail.map(({ to }) => to)).toEqual([EMAIL, 'new@example.test']);
    expect((await me(cookie)).json.email).toBe(EMAIL);

    // Works in another browser, and twice.
    for (let i = 0; i < 2; i++) expect((await confirm(mail[1])).status).toBe(200);
    expect((await me(cookie)).json).toMatchObject({ email: 'new@example.test', emailConfirmed: true });
    expect((await logIn()).status).toBe(401);
  });

  it('needs the password, with the same limit on guesses as elsewhere', async () => {
    const cookie = await signUp();
    mail.length = 0;
    expect((await post('change-email', { email: 'new@example.test' }, { cookie })).status).toBe(400);
    for (let i = 0; i < 10; i++) {
      expect((await change(cookie, 'new@example.test', 'wrong password')).json.error.code).toBe('WRONG_PASSWORD');
    }
    expect((await change(cookie, 'new@example.test')).status).toBe(429);
    expect((await callRoute(deleteMe, { cookie, body: { password: PASSWORD } })).status).toBe(429);
    expect(mail).toEqual([]);
  });

  it('warns the old address, without a link, while a reset can still stop it', async () => {
    const cookie = await signUp();
    mail.length = 0;
    await change(cookie, 'thief@example.test');
    const [notice] = sentTo(EMAIL);
    expect(notice.subject).toMatch(/being changed/);
    expect(notice.text).toMatch(/reset your password/i);
    // A reset does not undo a change that is confirmed already, so there is someone to write to.
    expect(notice.text).toMatch(/if the new address is not confirmed yet/);
    for (const part of [notice.text, notice.html]) expect(part).toContain('write to contact@example.test');
    expect(notice.text + notice.html).not.toMatch(/https?:|href|thief/);
  });

  it('does not start when the warning cannot be sent', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cookie = await signUp();
    const rows = await db.$count(verifications);
    vi.mocked(mailer.getMailer).mockReturnValueOnce({ send: () => Promise.reject(new Error('down')) });
    expect((await change(cookie, 'new@example.test')).status).toBe(500);
    expect(sentTo('new@example.test')).toEqual([]);
    expect(await db.$count(verifications)).toBe(rows);
    log.mockRestore();
  });

  it('refuses an address that is taken, now or by the time it is confirmed', async () => {
    const cookie = await signUp({ email: 'b@example.test' });
    await change(cookie, EMAIL);
    const sent = mail.at(-1)!;
    await signUp();
    expect((await change(cookie, EMAIL)).json.error.code).toBe('EMAIL_TAKEN');
    expect((await confirm(sent)).json.error.code).toBe('EMAIL_TAKEN');
    expect(issues((await change(cookie, 'b@example.test')).json)).toEqual([{ path: 'email', code: 'unchanged' }]);
    expect((await change('', 'x@example.test')).status).toBe(401);
  });

  it('withdraws links sent to a mistyped address, and old ones once it has changed', async () => {
    const cookie = await signUp();
    await change(cookie, 'typo@example.test');
    await change(cookie, 'right@example.test');
    const [first] = mail;
    const [typo] = sentTo('typo@example.test');
    const [right] = sentTo('right@example.test');
    expect((await confirm(typo)).json.error.code).toBe('LINK_INVALID');
    expect((await confirm(right)).status).toBe(200);
    expect((await confirm(first)).json.error.code).toBe('LINK_INVALID');
    expect((await me(cookie)).json.email).toBe('right@example.test');
  });
});

describe('confirmation links', () => {
  it('fail when expired, changed or invented', async () => {
    await signUp();
    const real = token(mail[0]);
    for (const wrong of ['x', `${real}x`, real.split('.')[0], `${crypto.randomUUID()}.${real.split('.')[1]}`]) {
      const { status, json } = await post('verify-email', { token: wrong });
      expect([status, json.error.code]).toEqual([400, 'LINK_INVALID']);
    }
    expect(JSON.stringify(await db.select().from(verifications))).not.toContain(real.split('.')[1]);
    await db.update(verifications).set({ expiresAt: sql`now()` });
    expect((await confirm(mail[0])).json.error.code).toBe('LINK_INVALID');
  });

  it('can be sent again, up to 5 emails an hour for one account, and not once confirmed', async () => {
    const cookie = await signUp();
    const resend = () => post('send-verification-email', {}, { cookie });
    for (let i = 0; i < 4; i++) expect((await resend()).status).toBe(200);
    expect((await resend()).json.error.code).toBe('RATE_LIMITED');
    expect(mail).toHaveLength(5);
    expect((await confirm(mail[0])).status).toBe(200);
    expect((await resend()).status).toBe(200);
    expect(mail).toHaveLength(5);
    expect((await post('send-verification-email')).status).toBe(401);
  });
});

describe('email limits', () => {
  const resend = (cookie: string, address?: string) => post('send-verification-email', {}, { cookie, address });

  it('store no links once they are reached', async () => {
    const cookie = await signUp();
    for (let i = 0; i < 4; i++) await resend(cookie);
    expect(await db.$count(verifications)).toBe(5);
    for (let i = 0; i < 3; i++) {
      expect((await resend(cookie)).status).toBe(429);
      expect((await post('request-password-reset', { email: EMAIL })).status).toBe(200);
    }
    expect(await db.$count(verifications)).toBe(5);
  });

  it.each(['RATE_LIMITED', 'EMAIL_QUOTA'])('leave the earlier link working when a change gets %s', async (code) => {
    const cookie = await signUp();
    expect((await changeEmail(cookie, 'right@example.test')).status).toBe(200);
    const earlier = mail.at(-1)!;
    if (code === 'EMAIL_QUOTA') await db.update(emailUsage).set({ count: 400 });
    else while ((await resend(cookie)).status === 200);
    expect((await changeEmail(cookie, 'other@example.test')).json.error.code).toBe(code);
    expect((await confirm(earlier)).status).toBe(200);
    expect((await me(cookie)).json.email).toBe('right@example.test');
  });

  it('protect one mailbox from many accounts', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const addresses = ['victim@gmail.com', 'victim@gmail.com', 'victim+1@gmail.com', 'v.ictim@gmail.com'];
    for (const email of [...addresses, ...addresses]) {
      const cookie = await signUp({ email });
      expect((await callRoute(deleteMe, { cookie, body: { password: PASSWORD } })).status).toBe(200);
    }
    expect(mail).toHaveLength(5);
    vi.mocked(console.warn).mockRestore();
  });

  it('keep one network address from using up everyone’s emails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const join = async (i: number, address: string) =>
      post('sign-up/email', { ...ana, email: `p${i}@example.test` }, { address });
    for (let i = 0; i < 10; i++) {
      const { json, cookies } = await join(i, '192.0.2.1');
      expect(json.emailSent).toBe(true);
      for (let n = 0; n < 4; n++) expect((await resend(jar(cookies), '192.0.2.1')).status).toBe(200);
    }
    expect((await join(10, '192.0.2.1')).json.emailSent).toBe(false);
    expect((await join(11, '192.0.2.2')).json.emailSent).toBe(true);
    // Resets say so, for unknown addresses too.
    for (const email of ['p11@example.test', 'nobody@example.test']) {
      expect((await post('request-password-reset', { email }, { address: '192.0.2.1' })).status).toBe(429);
    }
    vi.mocked(console.warn).mockRestore();
  });
});

describe('the daily email limit', () => {
  it('refuses the 401st email, but not the sign-up it belongs to', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await db.insert(emailUsage).values({ day: sql`(now() at time zone 'utc')::date` as never, count: 398 });
    const signUps = await Promise.all(
      Array.from({ length: 6 }, (_, i) => post('sign-up/email', { ...ana, email: `p${i}@example.test` })),
    );
    expect(signUps.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(signUps.filter(({ json }) => json.emailSent)).toHaveLength(2);
    expect(mail).toHaveLength(2);
    const { status, json } = await post('send-verification-email', {}, { cookie: jar(signUps[0].cookies) });
    expect([status, json.error.code]).toEqual([503, 'EMAIL_QUOTA']);
    vi.mocked(console.warn).mockRestore();
  });
});

describe('deleting an account', () => {
  it('needs the password, and removes trips, sessions and links', async () => {
    const cookie = await signUp();
    const kept = await signUp({ email: 'b@example.test' });
    const [{ id }] = await db.select().from(users).where(eq(users.email, EMAIL));
    const dates = { startDate: '2027-03-01', endDate: '2027-03-02' };
    const [trip] = await db
      .insert(trips)
      .values({ createdBy: id, clientToken: crypto.randomUUID(), title: 'Trip', ...dates })
      .returning();
    await db.insert(tripMembers).values({ tripId: trip.id, userId: id, role: 'owner' });
    const [city] = await db.select().from(cities).limit(1);
    const [itinerary] = await db.select().from(itineraries).limit(1);
    const [stop] = await db.insert(stops).values({ tripId: trip.id, cityId: city.id, position: 0, nights: 1 }).returning();
    await db.insert(plannedActivities).values({ stopId: stop.id, name: 'Walk', position: 0 });
    await db.insert(expenses).values({ tripId: trip.id, title: 'Taxi', category: 'transport', amountMinor: 1 });
    await db.insert(savedCities).values({ userId: id, cityId: city.id });
    await db.insert(savedItineraries).values({ userId: id, itineraryId: itinerary.id });
    const owned = [trips, tripMembers, stops, plannedActivities, expenses, savedCities, savedItineraries];
    const counts = () => Promise.all(owned.map((table) => db.$count(table)));
    await post('request-password-reset', { email: EMAIL });

    const remove = (password: string, options: Options = { cookie }) =>
      callRoute(deleteMe, { body: { password }, ...options });
    expect((await remove(PASSWORD, {})).status).toBe(401);
    expect((await remove('wrong password')).json.error.code).toBe('WRONG_PASSWORD');
    expect(await counts()).toEqual(owned.map(() => 1));

    const { status, cookies } = await remove(PASSWORD);
    expect(status).toBe(200);
    expect(cookies.at(-1)).toMatch(/Max-Age=0/i);
    expect((await me(cookie)).status).toBe(401);
    expect((await me(kept)).status).toBe(200);
    const left = await Promise.all([users, sessions, accounts, verifications].map((table) => db.$count(table)));
    expect(left).toEqual([1, 1, 1, 1]);
    expect(await counts()).toEqual(owned.map(() => 0));
    await signUp(); // the address is free again
  });
});

describe('the address space', () => {
  it.each([
    'get-session',
    'update-user',
    'delete-user',
    'list-sessions',
    'revoke-sessions',
    'verify-password',
    'sign-in/social',
    'reset-password/abc',
    'ok',
    '__proto__',
  ])('has no /api/auth/%s', async (path) => {
    const cookie = await signUp();
    const { status, json } = await post(path, { name: 'x', image: 'data:x' }, { cookie });
    expect([status, json.error.code]).toEqual([404, 'NOT_FOUND']);
  });

  it('refuses other sites and oversized bodies', async () => {
    const cookie = await signUp();
    for (const path of ['sign-up/email', 'sign-in/email', 'sign-out', 'change-password', 'verify-email']) {
      for (const origin of [null, 'https://evil.example']) {
        expect((await post(path, ana, { cookie, origin })).status).toBe(403);
      }
    }
    expect((await post('sign-in/email', { email: EMAIL, password: 'x'.repeat(200_000) })).status).toBe(413);
    expect((await me(cookie)).status).toBe(200);
  });
});

describe('make-admin', () => {
  it('promotes a confirmed account and refuses others', async () => {
    const cookie = await signUp();
    await expect(makeAdmin(db, 'nobody@example.test')).rejects.toThrow(/no account/);
    await expect(makeAdmin(db, EMAIL)).rejects.toThrow(/not confirmed/);
    expect((await me(cookie)).json.role).toBe('user');
    await confirm(mail[0]);
    await makeAdmin(db, 'ANA@example.test');
    expect((await me(cookie)).json.role).toBe('admin');
    expect(await db.$count(users, and(eq(users.role, 'admin'), eq(users.email, EMAIL)))).toBe(1);
  });
});

describe('the language of emails', () => {
  const storedLocale = async () => (await db.select({ locale: users.locale }).from(users))[0].locale;
  const choose = (locale: string, cookie?: string) => callRoute(chooseLanguage, { body: { locale }, cookie });

  it('is the one of the sign-up, and stays for later ones', async () => {
    await post('sign-up/email', ana, { language: 'fr-FR,fr;q=0.9' });
    expect(await storedLocale()).toBe('fr');
    await post('request-password-reset', { email: EMAIL }, { language: 'es' });
    expect(mail.map(({ subject }) => subject)).toEqual(['Confirmez votre adresse e-mail', 'Réinitialisez votre mot de passe']);
  });

  it('of an account without one is the one of the request', async () => {
    await signUp();
    await db.update(users).set({ locale: null });
    await post('request-password-reset', { email: EMAIL }, { language: 'es' });
    expect(mail.at(-1)!.subject).toBe('Restablece tu contraseña');
  });

  it('follows the choice of someone who is logged in, which is kept in a cookie', async () => {
    const cookie = await signUp();
    const chosen = await choose('hi', cookie);
    expect(chosen.status).toBe(200);
    expect(chosen.cookies.join()).toMatch(/locale=hi; Path=\/; Max-Age=31536000; HttpOnly; SameSite=Lax/);
    expect(await storedLocale()).toBe('hi');
  });

  it('can be chosen without an account, but only one that there is', async () => {
    expect((await choose('es')).status).toBe(200);
    expect((await choose('de')).status).toBe(400);
  });
});
