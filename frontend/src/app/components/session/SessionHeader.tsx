'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import type { Step } from '../../../types';
import { useAuth } from '../AuthContext';
import { useNotebook } from '../NotebookContext';
import Popup from '../popup';
import { fetchProgress } from '../progress';
import { furthestStep } from '../../../hooks/useProgress';
import SessionStepper from './SessionStepper';
import { stepForRoute } from './sessionSteps';

const SECONDARY_BUTTON =
  'shrink-0 rounded-[10px] border border-gray-200 bg-white px-4 py-2 text-[15px] font-bold leading-6 text-gray-900 hover:bg-gray-50';

// From the group review on, after each student has voted on their own
// (docs/ATS_DECISION.md). A new tab keeps the activity page and its socket live.
const SCREENER_PAGES = ['/res-review-group', '/interview-stage', '/makeOffer'];

// The top bar of every student step, rendered by StepLayout. The step timer
// from the design is left out until the server owns the time left (OAS-369);
// a browser-side countdown would disagree between group members.
export default function SessionHeader() {
  const { user } = useAuth();
  const { ready: notebookReady, open: notebookOpen, setOpen: setNotebookOpen } = useNotebook();
  const pathname = usePathname();
  const router = useRouter();
  const [savedStep, setSavedStep] = useState<Step>('none');
  const [confirmingLeave, setConfirmingLeave] = useState(false);

  // Each step has its own layout, so this runs again on every step change.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchProgress(user).then((step) => {
      if (!cancelled) setSavedStep(step);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // The student's own saved step, which moves forward with the group at each
  // gate. The page they are on is the floor while it loads, and on the job
  // description, whose own progress write may land after this read.
  const step = furthestStep(savedStep, stepForRoute(pathname) ?? 'none');

  return (
    <header className="flex h-[72px] shrink-0 items-center gap-8 border-b border-gray-200 bg-white px-8">
      <div className="flex shrink-0 items-end">
        <Image src="/nuhire_husky.png" alt="" width={48} height={48} priority className="-mr-1" />
        <span className="text-[32px] font-bold leading-none tracking-[-1.6px]">
          <span className="text-neu-red">NU</span>
          <span className="font-normal text-gray-900">Hire</span>
        </span>
      </div>

      <div className="min-w-0 flex-1" />
      <SessionStepper step={step} />
      <div className="min-w-0 flex-1" />

      <div className="flex shrink-0 items-center gap-3">
        {SCREENER_PAGES.includes(pathname) && (
          <a
            href="/screener"
            target="_blank"
            rel="noopener"
            aria-label="Screener results (opens in a new tab)"
            className={`${SECONDARY_BUTTON} inline-flex items-center gap-2`}
          >
            <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" aria-hidden="true">
              <path
                d="M3 13V8M8 13V3M13 13V6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            {/* The header has no room for the label below xl; the link's name carries it. */}
            <span className="hidden xl:inline">Screener results</span>
          </a>
        )}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('showInstructions'))}
          className={SECONDARY_BUTTON}
        >
          Instructions
        </button>
        {notebookReady && !notebookOpen && (
          <button type="button" onClick={() => setNotebookOpen(true)} className={SECONDARY_BUTTON}>
            Notebook
          </button>
        )}
        <button type="button" onClick={() => setConfirmingLeave(true)} className={SECONDARY_BUTTON}>
          Leave
        </button>
      </div>

      {confirmingLeave && (
        <Popup
          headline="Leave the activity?"
          message="You'll go back to the dashboard and can rejoin your group from there. Anything you haven't submitted on this page may be lost."
          confirmLabel="Leave"
          onConfirm={() => router.push('/dashboard')}
          onDismiss={() => setConfirmingLeave(false)}
        />
      )}
    </header>
  );
}
