import React from 'react';
import { Spinner } from './spinner';

// The kinds of the NUHire UI library's Button, plus the group-picker pills.
// Every kind has 10px corners and 15px bold text; the outlined ones a 1px border.
export type ButtonVariant =
  | 'primary' // red fill
  | 'secondary' // white, grey border, e.g. "Manage class"
  | 'brandOutline' // white, red border and text
  | 'neutral' // grey pill
  | 'neutralActive'; // the selected grey pill

const VARIANT: Record<ButtonVariant, { pill: boolean; colors: string }> = {
  primary: { pill: false, colors: 'bg-neu-red text-white hover:bg-red-700' },
  secondary: {
    pill: false,
    colors: 'border border-gray-200 bg-white text-gray-900 hover:bg-gray-50',
  },
  brandOutline: {
    pill: false,
    colors: 'border border-neu-red bg-white text-neu-red hover:bg-red-50',
  },
  neutral: { pill: true, colors: 'border border-gray-600 bg-white text-gray-600 hover:bg-gray-50' },
  neutralActive: { pill: true, colors: 'border border-gray-600 bg-gray-600 text-white' },
};

// Disabled looks the same for every kind, as the library draws it.
const DISABLED = 'bg-gray-100 text-gray-400 cursor-not-allowed';

// md is the library's 48px button; sm is the compact one the screens use
// inside cards and rows.
const SIZE = {
  md: 'px-5 py-3',
  sm: 'px-4 py-2',
};

type ButtonSize = keyof typeof SIZE;

/**
 * A Button's look, for an element that has to be something else, such as a
 * Next Link that navigates. Button itself is drawn from the same classes.
 */
export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  state = VARIANT[variant].colors
): string {
  const shape = VARIANT[variant].pill ? 'rounded-full' : 'rounded-[10px]';
  return `inline-flex items-center justify-center gap-2.5 text-[15px] leading-6 font-bold whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neu-red ${shape} ${SIZE[size]} ${state}`;
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
  // Disables the button and shows a spinner, for a request in flight.
  busy?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon,
  busy = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  // A busy button keeps its colours; it is working, not unavailable.
  const state = disabled ? DISABLED : `${VARIANT[variant].colors} ${busy ? 'cursor-wait' : ''}`;
  return (
    <button
      type={type}
      disabled={disabled || busy}
      className={`${buttonClass(variant, size, state)} ${className}`}
      {...rest}
    >
      {busy ? <Spinner size="sm" label="Working" /> : icon}
      {children}
    </button>
  );
};
