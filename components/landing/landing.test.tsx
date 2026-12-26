import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeServer, ME, sentTo, show } from '@/lib/client/testing';
import { LanguageSelect } from '@/components/shell/LanguageSelect';
import { chosen } from './chosen';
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

describe('the calendar of a search', () => {
  // A card opens a window with a press or a key; only the first of these points at it.
  it.each([
    ['pressed', (other: HTMLElement) => userEvent.click(other)],
    ['chosen with a key', async (other: HTMLElement) => {
      other.focus();
      await userEvent.keyboard('{Enter}');
    }],
  ])('closes when something else that opens a window is %s, which keeps the focus', async (_, use) => {
    show(
      <>
        <SearchBar destinations={[]} />
        <button aria-haspopup="dialog">Rome</button>
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: /^Start date/ }));
    await screen.findByRole('dialog', { name: 'Choose dates' });
    const other = screen.getByRole('button', { name: 'Rome' });
    await use(other);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(other).toHaveFocus();
  });
});

describe('the dates of a search', () => {
  it('are forgotten with the search that showed them', () => {
    const { unmount } = show(<SearchBar destinations={[]} />);
    chosen.dates = { start: '2031-05-01', end: '2031-05-07' };
    unmount();
    expect(chosen.dates).toEqual({ start: '', end: '' });
  });
});

describe('the window about a city', () => {
  it('gives the focus back to what opened it, after a photo flew in', () => {
    // As browsers do, opening moves the focus inside.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
      this.querySelector('button')?.focus();
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    const card = document.body.appendChild(document.createElement('button'));
    card.focus();
    const { unmount } = show(<CityDetail city={POPULAR[0]} from={card} others={[]} onChoose={() => {}} onClose={() => {}} />);
    expect(card).not.toHaveFocus();
    unmount();
    expect(card).toHaveFocus();
    card.remove();
  });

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
