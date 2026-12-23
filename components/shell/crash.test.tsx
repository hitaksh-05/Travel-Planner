import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import ErrorPage from '@/app/error';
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
