import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import ErrorPage from '@/app/error';
import GlobalError from '@/app/global-error';
import { fakeServer, show } from '@/lib/client/testing';

it('the crash page gives a reference and another try, never the text of the error', async () => {
  fakeServer();
  const reset = vi.fn();
  const error = Object.assign(new Error('connect ECONNREFUSED db.internal'), { digest: '12345' });
  show(<ErrorPage error={error} reset={reset} />);
  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent('12345');
  expect(alert).not.toHaveTextContent('ECONNREFUSED');
  await userEvent.click(screen.getByRole('button'));
  expect(reset).toHaveBeenCalledOnce();
});

it('the last resort page works without anything around it', () => {
  const error = Object.assign(new Error('connect ECONNREFUSED db.internal'), { digest: '12345' });
  const html = renderToString(<GlobalError error={error} reset={() => {}} />);
  expect(html).toMatch(/^<html lang="en">/);
  expect(html).toContain('Something went off track');
  expect(html).toContain('12345');
  expect(html).toContain('Try again');
  expect(html).not.toContain('ECONNREFUSED');
});
