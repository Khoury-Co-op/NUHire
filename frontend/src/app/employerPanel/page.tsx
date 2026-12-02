'use client';

import { useEffect, useState } from 'react';
import Navbar from '@/app/components/navbar';
import Popup from '@/app/components/popup';
import { PageLoader } from '@/app/components/spinner';
import { useAuth } from '@/app/components/AuthContext';
import { useProgress } from '@/hooks/useProgress';
import { API_BASE_URL } from '@/lib/api';
import type { ClassDebrief, PopupMessage } from '@/types';
import { GroupDebriefCard } from './GroupDebriefCard';

// The last step: every group in the section side by side, so the class can
// talk through who picked whom and why.
export default function ClassDebriefPage() {
  useProgress();
  const { user, loading } = useAuth();
  const [debrief, setDebrief] = useState<ClassDebrief | null>(null);
  const [error, setError] = useState<PopupMessage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/debrief`, { credentials: 'include' });
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body.error ?? 'The class results could not be loaded.');
        }
        setDebrief(body);
      } catch (err) {
        console.error('Failed to load the debrief:', err);
        setFailed(true);
        setError({
          headline: 'Could not load the class results',
          message: err instanceof Error ? err.message : 'Try refreshing the page.',
        });
      }
    };
    load();
  }, [user]);

  if (loading || (!debrief && !failed)) {
    return <PageLoader />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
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
