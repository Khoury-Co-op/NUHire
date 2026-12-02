'use client';

import type { ReactNode } from 'react';
import { useNotebook } from '@/app/components/NotebookContext';
import SessionHeader from './SessionHeader';
import NotebookPanel from '@/app/components/notebook/NotebookPanel';

// Each student step's layout.tsx renders this, which puts the session header
// above the page and docks the notebook beside it without editing the page.
// The page scrolls inside its own column, so the header and the notebook stay
// in view and a page fills the space with h-full rather than h-screen.
export default function StepLayout({ children }: { children: ReactNode }) {
  const { ready, open } = useNotebook();
  return (
    <div className="flex h-screen flex-col">
      <SessionHeader />
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
        {ready && open && (
          <aside className="w-[344px] shrink-0 p-3">
            <NotebookPanel />
          </aside>
        )}
      </div>
    </div>
  );
}
