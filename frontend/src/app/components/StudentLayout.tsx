'use client';

import type { ReactNode } from 'react';
import { useAuth } from './AuthContext';
import Navbar from './navbar';

// The frame for the student pages outside the activity steps, rendered by each
// page's layout.tsx the way StepLayout frames the steps. The navbar waits for
// a signed-in student so the full-screen loader and a signed-out visit look as
// they did when each page rendered its own navbar after those checks.
export default function StudentLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen flex-col">
      {user?.affiliation === 'student' && <Navbar />}
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
