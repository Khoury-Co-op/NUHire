import React from 'react';

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

// The design system's "App/Check row", used for qualification checks. A real
// checkbox sits underneath so keyboard and screen reader behaviour come free.
export const Checkbox: React.FC<CheckboxProps> = ({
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
      type="checkbox"
      className="peer sr-only"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span
      aria-hidden="true"
      className="flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] border-gray-400 bg-white text-[12px] leading-4 tracking-[0.24px] text-white peer-checked:border-red-600 peer-checked:bg-red-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-neu-red"
    >
      {checked ? '✓' : null}
    </span>
    <span className="text-[13px] leading-5 text-gray-500 peer-checked:text-gray-800">{label}</span>
  </label>
);
