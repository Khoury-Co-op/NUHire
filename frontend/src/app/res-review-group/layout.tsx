import type { ReactNode } from 'react';
import StepLayout from '@/app/components/session/StepLayout';

export default function Layout({ children }: { children: ReactNode }) {
  return <StepLayout>{children}</StepLayout>;
}
