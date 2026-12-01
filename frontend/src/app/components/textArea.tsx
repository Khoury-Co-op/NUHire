import React from 'react';

type TextAreaProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & {
  value: string;
  onChange: (value: string) => void;
  // Visible labels are up to the caller; this one is for screen readers when
  // the placeholder is the only text.
  label: string;
};

// The design system's "Text field": a white raised box with a grey hint. The
// Figma sets the hint in Lato Medium, which Google Fonts doesn't ship, so it
// uses Regular like the buttons do.
export const TextArea: React.FC<TextAreaProps> = ({
  value,
  onChange,
  label,
  rows = 7,
  className = '',
  ...rest
}) => (
  <textarea
    {...rest}
    rows={rows}
    value={value}
    aria-label={label}
    onChange={(e) => onChange(e.target.value)}
    className={`w-full resize-y rounded-lg bg-white p-[10px] text-base text-gray-800 placeholder:text-gray-400 drop-shadow-[0_4px_2px_rgba(0,0,0,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
  />
);
