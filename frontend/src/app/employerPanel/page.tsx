'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@/app/components/card';
import Chip, { type ChipKind } from '@/app/components/chip';
import Popup from '@/app/components/popup';
import { PageLoader } from '@/app/components/spinner';
import { useAuth } from '@/app/components/AuthContext';
import { useProgress } from '@/hooks/useProgress';
import { API_BASE_URL } from '@/lib/api';
import type { ClassDebrief, Offer, PopupMessage } from '@/types';
import { summarizeResults } from './classResults';

const RELEASE_POLL_MS = 10_000;

const OFFER_CHIP: Record<Offer['status'], { kind: ChipKind; label: string }> = {
  accepted: { kind: 'success', label: 'Accepted' },
  pending: { kind: 'warning', label: 'Waiting on the professor' },
  rejected: { kind: 'neutral', label: 'Declined' },
};

function StatCard({
  label,
  value,
  detail,
  chip,
}: {
  label: string;
  value: string;
  detail: string;
  chip?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-1 p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] leading-5 text-gray-500">{label}</p>
        {chip}
      </div>
      <p className="truncate text-[28px] font-bold leading-9 tracking-[-0.14px] text-gray-900">
        {value}
      </p>
      <p className="text-[13px] leading-5 text-gray-500">{detail}</p>
    </Card>
  );
}

// The last step, from the Figma "Results · released" frame: the student's own
// group's pick against the rest of the class, so they can talk through who
// picked whom and why.
export default function ClassDebriefPage() {
  useProgress();
  const { user, loading } = useAuth();
  const [debrief, setDebrief] = useState<ClassDebrief | null>(null);
  const [error, setError] = useState<PopupMessage | null>(null);
  const [failed, setFailed] = useState(false);
  const [waiting, setWaiting] = useState(false);

  // The results stay hidden until the professor releases them, and nothing is
  // pushed when they do, so a student waiting here checks again on a timer.
  useEffect(() => {
    if (!user) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/debrief`, { credentials: 'include' });
        const body = await res.json();
        if (stopped) return;
        if (res.status === 409 && body.resultsReleased === false) {
          setWaiting(true);
          timer = setTimeout(load, RELEASE_POLL_MS);
          return;
        }
        if (!res.ok) {
          throw new Error(body.error ?? 'The class results could not be loaded.');
        }
        setWaiting(false);
        setDebrief(body);
      } catch (err) {
        if (stopped) return;
        console.error('Failed to load the debrief:', err);
        setFailed(true);
        setError({
          headline: 'Could not load the class results',
          message: err instanceof Error ? err.message : 'Try refreshing the page.',
        });
      }
    };
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [user]);

  if (loading || (!debrief && !failed && !waiting)) {
    return <PageLoader />;
  }

  if (waiting) {
    return (
      <div className="flex flex-1 flex-col items-center bg-gray-50 px-4 py-16">
        <Card className="flex max-w-md flex-col gap-2 p-6 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Results are on their way</h1>
          <p className="text-[15px] leading-6 text-gray-500">
            Your professor will share them when the class is ready. This page updates on its own.
          </p>
        </Card>
      </div>
    );
  }

  const results = debrief ? summarizeResults(debrief, user?.group_id) : null;
  const ownChip = results?.ownPick ? OFFER_CHIP[results.ownPick.status] : null;
  const classPick = results?.classPick ?? [];
  // A tie at the top is no single class pick, so there is nothing to agree with.
  const tied = classPick.length > 1;
  const agreed = classPick[0]?.groups ?? 0;

  return (
    <div className="flex flex-1 flex-col bg-gray-50">
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-9 sm:px-6">
        <header className="flex flex-col gap-1.5">
          <h1 className="text-[40px] font-bold leading-[48px] tracking-[-0.4px] text-gray-900">
            Results
          </h1>
          {debrief && (
            <p className="text-[15px] leading-6 text-gray-500">Class {debrief.classId}</p>
          )}
        </header>

        {results && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                label="Your group’s pick"
                value={results.ownPick?.name ?? 'No offer yet'}
                detail={results.ownGroupId !== null ? `Group ${results.ownGroupId}` : ''}
                chip={ownChip && <Chip kind={ownChip.kind}>{ownChip.label}</Chip>}
              />
              <StatCard
                label="Class pick"
                value={tied ? 'Tied' : (classPick[0]?.name ?? '—')}
                detail={
                  tied
                    ? `${classPick.length} candidates at ${classPick[0].percent}% each`
                    : classPick.length
                      ? `${classPick[0].percent}% of groups`
                      : 'No group has made an offer'
                }
              />
              <StatCard
                label="Groups that agreed"
                value={tied || !classPick.length ? '—' : `${agreed} of ${results.groupsWithPick}`}
                detail={tied ? 'No single class pick' : 'matched the class pick'}
              />
            </div>

            <Card className="flex flex-col gap-3.5 p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold leading-6 text-gray-900">How groups voted</h2>
                <Chip kind="neutral">
                  {results.groupsWithPick === 1 ? '1 group' : `${results.groupsWithPick} groups`}
                </Chip>
              </div>
              {results.shares.length ? (
                <ul className="flex flex-col gap-3.5">
                  {results.shares.map((share) => (
                    <li key={share.candidateId} className="flex items-center gap-3.5">
                      <span className="w-[120px] shrink-0 truncate text-[13px] font-bold leading-5 text-gray-900">
                        {share.name}
                      </span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                        <span
                          className={`block h-full rounded-full ${share.ownPick ? 'bg-neu-red' : 'bg-gray-400'}`}
                          style={{ width: `${share.percent}%` }}
                        />
                      </span>
                      <span
                        className={`w-10 shrink-0 text-[13px] font-bold leading-5 ${share.ownPick ? 'text-red-700' : 'text-gray-500'}`}
                      >
                        {share.percent}%
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] leading-5 text-gray-500">
                  No group has made an offer yet.
                </p>
              )}
              {results.ownPick && (
                <p className="text-xs font-medium leading-4 tracking-[0.24px] text-gray-500">
                  Your group’s pick is shown in red.
                </p>
              )}
            </Card>
          </>
        )}
      </main>
      {error && (
        <Popup headline={error.headline} message={error.message} onDismiss={() => setError(null)} />
      )}
    </div>
  );
}
