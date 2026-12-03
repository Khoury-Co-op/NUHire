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
  primary: { pill: false, colors: 'bg-northeasternRed text-white hover:bg-red-700' },
  secondary: { pill: false, colors: 'border border-gray1 bg-white text-gray-900 hover:bg-gray0' },
  brandOutline: {
    pill: false,
    colors: 'border border-northeasternRed bg-white text-northeasternRed hover:bg-red-50',
  },
  neutral: { pill: true, colors: 'border border-gray4 bg-white text-gray4 hover:bg-gray0' },
  neutralActive: { pill: true, colors: 'border border-gray4 bg-gray4 text-white' },
};

// Disabled looks the same for every kind, as the library draws it.
const DISABLED = 'bg-gray-100 text-gray2 cursor-not-allowed';

// md is the library's 48px button; sm is the compact one the screens use
// inside cards and rows.
const SIZE = {
  md: 'px-5 py-3',
  sm: 'px-4 py-2',
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: keyof typeof SIZE;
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
  const { pill, colors } = VARIANT[variant];
  const shape = pill ? 'rounded-full' : 'rounded-[10px]';
  // A busy button keeps its colours; it is working, not unavailable.
  const state = disabled ? DISABLED : `${colors} ${busy ? 'cursor-wait' : ''}`;
  return (
    <button
      type={type}
      disabled={disabled || busy}
      className={`inline-flex items-center justify-center gap-2.5 text-[15px] leading-6 font-bold whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-northeasternRed ${shape} ${SIZE[size]} ${state} ${className}`}
      {...rest}
    >
      {busy ? <Spinner size="sm" label="Working" /> : icon}
      {children}
    </button>
  );
};

export type IconButtonIcon = 'question' | 'info' | 'lock' | 'user';

// Question and info are drawn as letters, the same way as an avatar initial.
const ICON_LETTER = { question: '?', info: 'i' } as const;

// The library's open-lock glyph in the button's text colour. 16x21 unless the
// caller sizes it.
export const LockIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-[21px]' }) => (
  <svg viewBox="0 0 16 21" fill="currentColor" className={className} aria-hidden>
    <path d="M2 7H11V5C11 4.16667 10.7083 3.45833 10.125 2.875C9.54167 2.29167 8.83333 2 8 2C7.16667 2 6.45833 2.29167 5.875 2.875C5.29167 3.45833 5 4.16667 5 5H3C3 3.61667 3.48767 2.43767 4.463 1.463C5.43833 0.488334 6.61733 0.000667349 8 6.82594e-07C9.38267 -0.000665984 10.562 0.487001 11.538 1.463C12.514 2.439 13.0013 3.618 13 5V7H14C14.55 7 15.021 7.196 15.413 7.588C15.805 7.98 16.0007 8.45067 16 9V19C16 19.55 15.8043 20.021 15.413 20.413C15.0217 20.805 14.5507 21.0007 14 21H2C1.45 21 0.979333 20.8043 0.588 20.413C0.196666 20.0217 0.000666667 19.5507 0 19V9C0 8.45 0.196 7.97933 0.588 7.588C0.98 7.19667 1.45067 7.00067 2 7ZM9.413 15.413C9.80433 15.021 10 14.55 10 14C10 13.45 9.80433 12.9793 9.413 12.588C9.02167 12.1967 8.55067 12.0007 8 12C7.44933 11.9993 6.97867 12.1953 6.588 12.588C6.19733 12.9807 6.00133 13.4513 6 14C5.99867 14.5487 6.19467 15.0197 6.588 15.413C6.98133 15.8063 7.452 16.002 8 16C8.548 15.998 9.019 15.8023 9.413 15.413Z" />
  </svg>
);

// One of the library's four icons, or a letter such as an avatar initial.
type IconButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  // The button has no visible text, so it needs a name.
  label: string;
} & ({ icon: IconButtonIcon; letter?: never } | { letter: string; icon?: never });

// The library's BTN Icons: a 40px white circle around a 32px red ring.
export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  letter,
  label,
  type = 'button',
  className = '',
  ...rest
}) => {
  let glyph: React.ReactNode;
  if (icon === 'lock') glyph = <LockIcon className="w-3 h-4" />;
  else if (icon === 'user')
    glyph = (
      <span className="flex flex-col items-center gap-0.5 pt-[9px]" aria-hidden>
        <span className="block size-2.5 rounded-full bg-current" />
        <span className="block w-4 h-5 rounded-[10px] bg-current" />
      </span>
    );
  else
    glyph = (
      <span className="text-2xl font-black leading-none" aria-hidden>
        {icon ? ICON_LETTER[icon] : letter}
      </span>
    );

  return (
    <button
      type={type}
      aria-label={label}
      className={`flex items-center justify-center size-10 rounded-full bg-white shadow-raised hover:shadow-pressed active:shadow-pressed ${className}`}
      {...rest}
    >
      <span className="flex items-center justify-center size-8 rounded-full border-2 border-northeasternRed text-northeasternRed overflow-hidden">
        {glyph}
      </span>
    </button>
  );
};
