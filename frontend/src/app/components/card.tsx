import React from 'react';

// The surfaces the Figma screens use: the dashboard's white cards, the
// session banner's red-bordered one, and the landing page's grey panel.
// Callers set the padding, since the screens use several sizes.
const TONE = {
  default: 'bg-white border border-gray-200',
  highlighted: 'bg-white border-2 border-neu-red',
  panel: 'bg-gray-50',
};

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: keyof typeof TONE;
  title?: string;
}

export const Card: React.FC<CardProps> = ({
  tone = 'default',
  title,
  className = '',
  children,
  ...rest
}) => (
  <div className={`rounded-2xl shadow-card ${TONE[tone]} ${className}`} {...rest}>
    {title && <h2 className="text-2xl font-bold text-black mb-2">{title}</h2>}
    {children}
  </div>
);
