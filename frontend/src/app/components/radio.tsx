import React from 'react';

interface RadioProps {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

// The design system's "App/Radio". Group several with the same `name`; the
// native input underneath gives arrow-key movement within the group.
export const Radio: React.FC<RadioProps> = ({
  name,
  value,
  checked,
  onChange,
  label,
  disabled = false,
  className = '',
}) => (
  <label
    className={`inline-flex items-center gap-[10px] ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${className}`}
  >
    <input
      type="radio"
      className="peer sr-only"
      name={name}
      value={value}
      checked={checked}
      disabled={disabled}
      aria-label={label ? undefined : value}
      onChange={() => onChange(value)}
    />
    <span
      aria-hidden="true"
      className="flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-gray-400 bg-white peer-checked:border-red-600 peer-checked:bg-red-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-neu-red"
    >
      {checked ? <span className="size-2 rounded-full bg-white" /> : null}
    </span>
    {label ? <span className="text-[13px] leading-5 text-gray-800">{label}</span> : null}
  </label>
);
