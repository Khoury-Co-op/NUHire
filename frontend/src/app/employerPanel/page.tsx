'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/app/components/card';
import Popup from '@/app/components/popup';
import { PageLoader } from '@/app/components/spinner';
import { useAuth } from '@/app/components/AuthContext';
import { useProgress } from '@/hooks/useProgress';
import { API_BASE_URL } from '@/lib/api';
import type { ClassDebrief, PopupMessage } from '@/types';
import { GroupDebriefCard } from './GroupDebriefCard';

const RELEASE_POLL_MS = 10_000;

// The last step: every group in the section side by side, so the class can
// talk through who picked whom and why.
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

  return (
    <div className="flex flex-1 flex-col bg-gray-50">
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10">
        <header className="flex flex-col gap-1">
          <h1 className="text-[32px] font-bold leading-10 text-gray-800">Class debrief</h1>
          <p className="text-base text-gray-600">
            How every group in your section voted, rated and decided.
          </p>
        </header>

        {debrief && debrief.groups.length ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {debrief.groups.map((g) => (
              <GroupDebriefCard
                key={g.groupId}
                group={g}
                isOwnGroup={g.groupId === user?.group_id}
              />
            ))}
          </div>
        ) : debrief ? (
          <p className="text-gray-600">No groups in this class yet.</p>
        ) : null}

        <a
          href="/dashboard"
          className="self-start rounded-full bg-red-600 px-6 py-2 font-bold text-white hover:bg-red-700"
        >
          Back to dashboard
        </a>
      </main>
      {error && (
        <Popup headline={error.headline} message={error.message} onDismiss={() => setError(null)} />
      )}
    </div>
  );
}
