import React from 'react';

type TextAreaProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & {
  value: string;
  onChange: (value: string) => void;
  // Visible labels are up to the caller; this one is for screen readers when
  // the placeholder is the only text.
  label: string;
};

// App UI has no text area, so this follows its "App/Code field": a 1px grey
// border that darkens on focus, 12px corners and no shadow. The hint is
// gray-500, since the Figma's #8A8A8A is 3.4:1 on white and fails AA.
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
    className={`w-full resize-y rounded-xl border border-gray-400 bg-white px-4 py-3 text-base text-gray-800 placeholder:text-gray-500 focus:border-gray-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neu-red disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
  />
);
