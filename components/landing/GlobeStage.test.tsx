import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { show } from '@/lib/client/testing';
import { GlobeStage } from './GlobeStage';

const loaded = vi.hoisted(() => vi.fn());
vi.mock('@/components/ImmersiveGlobe', () => {
  loaded();
  return {
    ImmersiveGlobe: function Fake({ onReady, paused }: { onReady(): void; paused: boolean }) {
      useEffect(onReady, [onReady]);
      return <p>{paused ? 'resting' : 'turning'}</p>;
    },
  };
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
    const { container } = show(<GlobeStage />);
    await near?.();
    await runIdleWork();
    expect(loaded).not.toHaveBeenCalled();
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('is not loaded while it is far from view', async () => {
    device({});
    show(<GlobeStage />);
    await runIdleWork();
    expect(loaded).not.toHaveBeenCalled();
  });

  it('is loaded only once it is near and the browser is idle', async () => {
    device({});
    const { container } = show(<GlobeStage />);
    await near();
    expect(container.querySelector('svg')).toBeInTheDocument();
    await act(async () => {});
    expect(loaded).not.toHaveBeenCalled();
    await runIdleWork();
    await waitFor(() => expect(container).toHaveTextContent('turning'));
    fireEvent.click(screen.getByRole('button', { name: 'Pause the globe' }));
    expect(container).toHaveTextContent('resting');
    fireEvent.click(screen.getByRole('button', { name: 'Play the globe' }));
    expect(container).toHaveTextContent('turning');
  });
});
