import type { ComponentProps } from 'react';

const VARIANTS = {
  primary: 'btn-primary',
  dark: 'btn-dark',
  /** For dark backgrounds. */
  ghost: 'btn-ghost-ivory',
  /** For light backgrounds. */
  outline: 'btn-outline',
  danger: 'btn-danger',
} as const;
export type ButtonVariant = keyof typeof VARIANTS;

/** The look of a button, for links too: `<Link className={buttonClass('primary')}>`. */
export const buttonClass = (variant: ButtonVariant = 'primary', className = '') =>
  `${VARIANTS[variant]} justify-center ${className}`.trim();

/**
 * While `busy` it ignores presses but keeps the focus, which a disabled button
 * would lose. Give it a text that says what is happening.
 */
export function Button({
  variant,
  busy = false,
  className,
  onClick,
  type = 'button',
  ...rest
}: ComponentProps<'button'> & { variant?: ButtonVariant; busy?: boolean }) {
  return (
    <button
      {...rest}
      type={type}
      aria-disabled={busy || undefined}
      className={buttonClass(variant, className)}
      onClick={busy ? (event) => event.preventDefault() : onClick}
    />
  );
}
