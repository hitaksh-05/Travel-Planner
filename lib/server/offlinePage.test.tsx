import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { claim, readSaved, saveTrip } from '@/lib/client/offline';
import texts from '@/messages/en.offline.json';
import { offlinePage } from './offlinePage';

/** Puts the page into the test's browser and runs its script. */
function visit(path: string) {
  window.history.replaceState(null, '', path);
  const page = new DOMParser().parseFromString(offlinePage('en', texts.offline), 'text/html');
  const [data, script] = [...page.querySelectorAll('script')];
  script.remove();
  document.body.innerHTML = page.body.innerHTML;
  expect(data.id).toBe('texts');
  new Function(script.textContent!)();
}

beforeEach(() => {
  claim('u1');
  saveTrip('u1', {
    id: 't1',
    title: '<img src=x onerror=alert(1)>',
    summary: ['Two nights'],
    sections: [{ title: 'Day 1', rows: [['09:30 Walk', '€12.50 per person']] }],
  });
});

describe('the page without a connection', () => {
  // The build turns texts with placeholders into something that this page cannot read.
  it('has texts without placeholders only', () => {
    expect(Object.values(texts.offline).filter((text) => /[{}<>]/.test(text))).toEqual([]);
  });

  it('shows a saved trip as text, marked as a copy', () => {
    visit('/trips/t1');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('<img src=x onerror=alert(1)>');
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText(/Offline copy, saved/)).toBeInTheDocument();
    expect(screen.getByText('09:30 Walk')).toBeInTheDocument();
  });

  it('lists the saved trips on other addresses, and says when one is not saved', () => {
    visit('/trips/other');
    expect(screen.getByText(texts.offline.notSaved)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /onerror/ })).toHaveAttribute('href', '/trips/t1');
  });

  it('can remove the copies', () => {
    visit('/dashboard');
    fireEvent.click(screen.getByRole('button', { name: texts.offline.remove }));
    expect(readSaved().trips).toEqual([]);
    expect(screen.queryByRole('link', { name: /onerror/ })).toBeNull();
    expect(screen.getByText(texts.offline.none)).toBeInTheDocument();
  });
});
