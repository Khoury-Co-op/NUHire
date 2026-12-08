'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';

type Session = { id: number; resultsReleasedAt: string | null };

const post = (path: string, body?: unknown) =>
  fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

// Whether students can see this class's results, and the professor's way to
// let them. The API releases a class session's results, and only the newest
// one's. Nothing in the app starts sessions yet, so a class with none gets one
// here, which is what the release then applies to. That session is ended once
// released, or the advisor dashboard would show the class as live for good.
export function useResultsRelease(crn: string | null | undefined) {
  const [released, setReleased] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!crn) return;
    try {
      const res = await fetch(`${API_BASE_URL}/sessions/${encodeURIComponent(crn)}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error(`sessions ${res.status}`);
      const [newest]: Session[] = await res.json();
      setReleased(!!newest?.resultsReleasedAt);
    } catch (err) {
      console.error('Failed to read whether results are released:', err);
    }
  }, [crn]);

  useEffect(() => {
    load();
  }, [load]);

  const release = async () => {
    if (!crn) return;
    setBusy(true);
    setError(null);
    const classPath = `/sessions/${encodeURIComponent(crn)}`;
    try {
      const list = await fetch(`${API_BASE_URL}${classPath}`, { credentials: 'include' });
      if (!list.ok) throw new Error(`sessions ${list.status}`);
      let [newest]: Session[] = await list.json();
      const startedHere = !newest;
      if (!newest) {
        const started = await post(`${classPath}/start`, { mode: 'instructor' });
        if (!started.ok) throw new Error(`start ${started.status}`);
        newest = await started.json();
      }
      const res = await post(`${classPath}/${newest.id}/release-results`);
      if (!res.ok) throw new Error(`release ${res.status}`);
      setReleased(true);
      if (startedHere) {
        const ended = await post(`${classPath}/end`);
        if (!ended.ok)
          console.error(`Released, but ending the session failed with ${ended.status}`);
      }
    } catch (err) {
      console.error('Failed to release results:', err);
      setError('Could not release the results. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return { released, busy, error, release, clearError: () => setError(null) };
}
