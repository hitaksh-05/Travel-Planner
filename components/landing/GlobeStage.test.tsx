import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobeStage } from './GlobeStage';

const loaded = vi.hoisted(() => vi.fn());
vi.mock('@/components/ImmersiveGlobe', () => {
  loaded();
  return { ImmersiveGlobe: () => <p>turning</p> };
});

let idle: (() => void)[] = [];
let near: () => void;
const device = ({ reducedMotion = false, webgl = true }) => {
  idle = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        near = () => act(() => callback([{ isIntersecting: true }]));
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('requestIdleCallback', (work: () => void) => idle.push(work));
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(webgl ? ({ getExtension: () => null } as never) : null);
};
const runIdleWork = () => act(async () => idle.forEach((work) => work()));

describe('the globe', () => {
  beforeEach(() => loaded.mockClear());

  // The successful case comes last, because a module is only loaded once.
  it.each([
    ['for reduced motion', { reducedMotion: true }],
    ['without WebGL', { webgl: false }],
  ])('stays a drawing %s', async (_, limits) => {
    device(limits);
    const { container } = render(<GlobeStage />);
    await near?.();
    await runIdleWork();
    expect(loaded).not.toHaveBeenCalled();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('is not loaded while it is far from view', async () => {
    device({});
    render(<GlobeStage />);
    await runIdleWork();
    expect(loaded).not.toHaveBeenCalled();
  });

  it('is loaded only once it is near and the browser is idle', async () => {
    device({});
    const { container } = render(<GlobeStage />);
    await near();
    expect(container.querySelector('svg')).toBeInTheDocument();
    await act(async () => {});
    expect(loaded).not.toHaveBeenCalled();
    await runIdleWork();
    await waitFor(() => expect(container).toHaveTextContent('turning'));
  });
});
