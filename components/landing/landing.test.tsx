import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeServer, ME, sentTo, show } from '@/lib/client/testing';
import { LanguageSelect } from '@/components/shell/LanguageSelect';
import { CityDetail } from './CityDetail';
import { POPULAR } from './data';
import { SearchBar } from './SearchBar';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', async (original) => ({ ...(await original()), useRouter: () => ({ push }), usePathname: () => '/' }));
vi.mock('@/lib/client/navigate', async (original) => ({ ...(await original()), reload: vi.fn() }));

beforeEach(() => {
  push.mockClear();
  fakeServer({ 'POST /api/v1/language': () => null });
});

describe('the budget of a search', () => {
  const search = async (budget: string) => {
    show(<SearchBar destinations={[]} />);
    await userEvent.type(screen.getByLabelText('Budget'), budget);
    await userEvent.click(screen.getByRole('button', { name: 'Plan this trip' }));
  };

  it.each(['lots', '-5', '2000-3000'])('says that %s cannot be taken, and stays', async (budget) => {
    await search(budget);
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Budget')).toHaveAccessibleDescription(/amount/i);
  });

  it('goes on with an amount that has a currency sign', async () => {
    await search('₹50000');
    expect(push).toHaveBeenCalledWith('/trips/new?budget=%E2%82%B950000');
  });
});

describe('the window about a city', () => {
  it('moves to the heading when another city is chosen', () => {
    HTMLDialogElement.prototype.showModal ??= () => {};
    HTMLDialogElement.prototype.close ??= () => {};
    const [first, second] = POPULAR;
    function Chooser() {
      const [city, setCity] = useState(first);
      return (
        <>
          <CityDetail city={city} others={[]} onChoose={() => {}} onClose={() => {}} />
          <button onClick={() => setCity(second)}>next</button>
        </>
      );
    }
    show(<Chooser />);
    const heading = () => screen.getByRole('heading', { level: 2, hidden: true });
    expect(heading()).not.toHaveFocus();
    fireEvent.click(screen.getByText('next'));
    expect(heading()).toHaveFocus();
  });
});

describe('choosing a language', () => {
  const asked = () => {
    const sent = fakeServer({ 'POST /api/v1/language': () => null }, ME);
    show(<LanguageSelect />);
    return { select: screen.getByRole('combobox', { name: 'Language' }), sent: () => sentTo(sent, 'POST /api/v1/language') };
  };
  const arrow = (select: HTMLElement, value: string) => {
    fireEvent.keyDown(select, { key: 'ArrowDown' });
    fireEvent.change(select, { target: { value } });
  };

  it.each([
    ['Enter', (select: HTMLElement) => fireEvent.keyDown(select, { key: 'Enter' })],
    ['leaving it', (select: HTMLElement) => fireEvent.blur(select)],
  ])('waits with the arrow keys until %s', async (_, confirm) => {
    const { select, sent } = asked();
    arrow(select, 'es');
    arrow(select, 'fr');
    expect(select).toHaveValue('fr');
    expect(sent()).toHaveLength(0);
    confirm(select);
    await vi.waitFor(() => expect(sent().map(({ body }) => body)).toEqual([{ locale: 'fr' }]));
  });

  it('forgets what the arrows showed on Escape', () => {
    const { select, sent } = asked();
    arrow(select, 'fr');
    fireEvent.keyDown(select, { key: 'Escape' });
    fireEvent.blur(select);
    expect(select).toHaveValue('en');
    expect(sent()).toHaveLength(0);
  });
});
