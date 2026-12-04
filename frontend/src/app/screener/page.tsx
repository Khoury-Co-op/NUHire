'use client';

import type { ReactNode } from 'react';
import Navbar from '@/app/components/navbar';
import Chip from '@/app/components/chip';
import ScreenerCard from '@/app/components/screenerCard';
import { useAuth } from '@/app/components/AuthContext';
import { useJobDescription } from '@/hooks/useJobDescription';
import { useProgress } from '@/hooks/useProgress';
import { orderForScreen, useScreeningResults } from '@/hooks/useScreeningResults';

// Not a step: opened in its own tab from the step header, from the group review on.
// useProgress sends a student who has not reached it back to their step, and
// the API refuses the results to them as well.

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neu-red';

function Notice({
  title,
  chip,
  children,
  action,
}: {
  title: string;
  chip?: ReactNode;
  children: ReactNode;
  action?: { label: string; busyLabel?: string; busy?: boolean; onClick: () => void };
}) {
  return (
    <section className="flex max-w-[560px] flex-col gap-3.5 rounded-2xl border border-gray-200 bg-white p-6 shadow-card">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-base font-bold leading-6 text-gray-800">{title}</h2>
        {chip}
      </div>
      <p className="text-[0.8125rem] leading-5 text-gray-600">{children}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          disabled={action.busy}
          aria-busy={action.busy}
          className={`min-h-11 self-start rounded-[10px] border border-neu-red bg-white px-5 py-2.5 text-[0.9375rem] font-bold leading-6 text-neu-red hover:bg-red-50 disabled:cursor-wait disabled:opacity-60 disabled:hover:bg-white ${FOCUS}`}
        >
          {action.busy ? (action.busyLabel ?? action.label) : action.label}
        </button>
      )}
    </section>
  );
}

function LoadingCards() {
  return (
    <div aria-busy="true" className="grid gap-4 md:grid-cols-2">
      <p className="sr-only" role="status">
        Loading screener results
      </p>
      {[0, 1, 2, 3].map((n) => (
        <div
          key={n}
          aria-hidden="true"
          className="flex flex-col gap-3.5 rounded-2xl border border-gray-200 bg-white p-5 shadow-card motion-safe:animate-pulse"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-full bg-gray-100" />
            <div className="h-4 w-1/3 rounded bg-gray-100" />
          </div>
          <div className="h-2 rounded-full bg-gray-100" />
          <div className="h-3 w-11/12 rounded bg-gray-100" />
          <div className="h-3 w-2/3 rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

const Screener = () => {
  const cleared = useProgress();
  const { user, loading: authLoading } = useAuth();
  const {
    job,
    loading: jobLoading,
    error: jobError,
    refetch: refetchJob,
  } = useJobDescription(user);
  const { candidates, loading, error, retry, retrying } = useScreeningResults(
    user,
    job?.id ?? null,
    cleared
  );

  // Settled is everything the screener has finished with, done or not; only
  // done ones were actually screened.
  const settled = candidates?.filter((c) => c.status !== 'pending').length ?? 0;
  const screened = candidates?.filter((c) => c.status === 'done').length ?? 0;
  const total = candidates?.length ?? 0;
  const subtitle = [job?.title, user?.group_id ? `Group ${user.group_id}` : null]
    .filter(Boolean)
    .join(' · ');

  let body: ReactNode;
  // Nothing shows until useProgress has let the student stay, so a slow
  // progress check never flashes results at someone it is about to send back.
  if (!cleared || authLoading || jobLoading || (job?.id && loading && !candidates)) {
    body = <LoadingCards />;
  } else if (!user?.group_id || !user.class) {
    body = (
      <Notice title="You’re not in a group yet">
        Screener results belong to a group. They show up here once your professor puts you in one.
      </Notice>
    );
  } else if (jobError === 'none') {
    body = (
      <Notice title="Your group doesn’t have a job yet">
        The screener scores resumes against your group’s job. Results show up here once your
        professor assigns one.
      </Notice>
    );
  } else if (jobError || !job?.id) {
    body = (
      <Notice
        title="Couldn’t load your group’s job"
        chip={<Chip kind="warning">Couldn’t load</Chip>}
        action={{ label: 'Try again', onClick: refetchJob }}
      >
        Check your connection and try again. Your work in the activity is not affected.
      </Notice>
    );
  } else if (error === 'notYet') {
    body = (
      <Notice title="Screener results aren’t open to you yet">
        They open once you finish your own resume review, so they can’t sway your votes.
      </Notice>
    );
  } else if (error === 'forbidden') {
    body = (
      <Notice title="These screener results aren’t your group’s">
        This page shows your own group’s results. If you just changed groups, reload the page.
      </Notice>
    );
  } else if (!candidates) {
    body = (
      <Notice
        title="Couldn’t load the screener results"
        chip={<Chip kind="warning">Couldn’t load</Chip>}
        action={{ label: 'Try again', busyLabel: 'Trying again…', busy: retrying, onClick: retry }}
      >
        Check your connection and try again. Your work in the activity is not affected.
      </Notice>
    );
  } else if (candidates.length === 0) {
    body = (
      <Notice title="No screener results yet">
        Results appear once your professor sets the keywords for {job.title}. This page checks again
        on its own.
      </Notice>
    );
  } else {
    body = (
      <>
        {error && (
          <p role="status" className="text-[0.8125rem] leading-5 text-warning-700">
            Couldn’t refresh just now. These are the last results loaded.{' '}
            <button
              type="button"
              onClick={retry}
              disabled={retrying}
              aria-busy={retrying}
              className={`font-bold underline underline-offset-4 disabled:cursor-wait disabled:opacity-60 ${FOCUS}`}
            >
              {retrying ? 'Trying again…' : 'Try again'}
            </button>
          </p>
        )}
        <ul className="grid gap-4 md:grid-cols-2">
          {orderForScreen(candidates).map((candidate) => (
            <li key={candidate.resume_id} className="h-full">
              <ScreenerCard candidate={candidate} />
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 selection:bg-red-100 selection:text-gray-800">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-6 sm:py-9">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[1.75rem] font-bold leading-9 tracking-[-0.01em] text-gray-800 sm:text-[2.5rem] sm:leading-[3rem]">
              Screener results
            </h1>
            {subtitle && <p className="text-[0.9375rem] leading-6 text-gray-500">{subtitle}</p>}
          </div>
          {total > 0 && (
            <div className="sm:pb-1" aria-live="polite">
              {settled < total ? (
                <Chip kind="info">
                  Screening · {settled} of {total} done
                </Chip>
              ) : screened === total ? (
                <Chip kind="success">All {total} screened</Chip>
              ) : (
                <Chip kind="neutral">
                  {screened} of {total} screened
                </Chip>
              )}
            </div>
          )}
        </header>
        <p className="max-w-[70ch] text-[0.8125rem] leading-5 text-gray-500">
          Each score counts your job’s keywords in that resume: in full where it shows a skill in
          use, half where it only lists one. AI wrote the notes from the resume text, so they can be
          wrong. Check the resume before you rely on them.
        </p>
        {body}
      </main>
    </div>
  );
};

export default Screener;
