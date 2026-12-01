import React from 'react';

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  // Read aloud by screen readers, since the switch has no visible text.
  label: string;
  disabled?: boolean;
  className?: string;
}

// The design system's "App/Toggle". The off track is gray-400 so the control's
// edge keeps 3:1 contrast against white, per the Figma note.
export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
  className = '',
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`flex h-6 w-11 shrink-0 items-center rounded-full p-[2px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${checked ? 'justify-end bg-red-600' : 'justify-start bg-gray-400'} ${className}`}
  >
    <span className="size-5 rounded-full bg-white" />
  </button>
);
