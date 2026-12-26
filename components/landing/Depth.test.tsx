import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Depth } from './Depth';

const scrollTo = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  window.dispatchEvent(new Event('scroll'));
};

afterEach(() => scrollTo(0));

describe('the first screen, scrolled', () => {
  it('takes out of use what has faded from sight, and gives it back', async () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { value: 900, configurable: true });
    render(
      <>
        <section data-parallax>
          <div data-fades data-testid="actions" />
        </section>
        <Depth />
      </>,
    );
    const actions = screen.getByTestId('actions');
    expect(actions).not.toHaveAttribute('inert');
    scrollTo(window.innerHeight / 2);
    await waitFor(() => expect(actions).toHaveAttribute('inert'));
    scrollTo(0);
    await waitFor(() => expect(actions).not.toHaveAttribute('inert'));
  });
});
