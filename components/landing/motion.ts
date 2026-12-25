/** Also true where the browser cannot say, so that nothing moves by mistake. */
export const prefersLessMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
