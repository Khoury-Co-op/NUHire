import React from 'react';

export type ChipKind = 'neutral' | 'brand' | 'success' | 'warning' | 'solid' | 'info';

// The design system's "App/Chip". Success and warning use the library's own
// green and amber, which the Tailwind palette doesn't carry.
const KIND_CLASS: Record<ChipKind, string> = {
  neutral: 'bg-gray-100 text-gray-600',
  brand: 'bg-red-50 text-red-700',
  success: 'bg-[#e3f3ea] text-[#1a6b45]',
  warning: 'bg-[#fcf0d6] text-[#8f5200]',
  solid: 'bg-red-600 text-white',
  info: 'bg-blue-100 text-blue-600',
};

interface ChipProps {
  kind?: ChipKind;
  children: React.ReactNode;
  className?: string;
}

export const Chip: React.FC<ChipProps> = ({ kind = 'neutral', children, className = '' }) => (
  <span
    className={`inline-flex items-center rounded-full px-[10px] py-1 text-xs leading-4 tracking-[0.24px] whitespace-nowrap ${KIND_CLASS[kind]} ${className}`}
  >
    {children}
  </span>
);
