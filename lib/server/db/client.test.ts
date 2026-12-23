import { expect, it } from 'vitest';
import { connectionTo } from './client';

it('a database on this computer needs no encryption', () => {
  const url = 'postgresql://postgres:postgres@localhost:5433/globetrotter';
  expect(connectionTo(url)).toEqual({ connectionString: url });
});

it('any other database must prove who it is, whatever the address says', () => {
  const url = 'postgresql://postgres.abc:pass@db.example.test:6543/postgres';
  for (const options of ['', '?sslmode=disable', '?sslmode=no-verify&uselibpqcompat=true']) {
    expect(connectionTo(url + options, undefined)).toEqual({
      connectionString: url,
      ssl: { rejectUnauthorized: true, ca: undefined },
    });
  }
  expect(connectionTo(url, 'line 1\\nline 2').ssl).toEqual({ rejectUnauthorized: true, ca: 'line 1\nline 2' });
});
