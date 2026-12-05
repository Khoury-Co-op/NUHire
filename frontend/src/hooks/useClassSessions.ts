'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getJson } from '@/app/components/manageGroups/loadBoard';
import { afterPoll } from '@/lib/sessions';
import type { ClassSession } from '@/types';
import { usePollWhileVisible } from './usePollWhileVisible';

// Sessions start and end from outside this page, so it rechecks on a timer,
// like the live view does.
const POLL_MS = 10000;

const sessionsOf = (crn: number) =>
  getJson<ClassSession[]>(`/sessions/${crn}`).catch((error) => {
    console.error(`Error loading sessions for class ${crn}:`, error);
    return null;
  });

/** Each class's sessions, newest first, by CRN; null where loading failed. */
export function useClassSessions(crns: number[]): Map<number, ClassSession[] | null> {
  const [sessions, setSessions] = useState(new Map<number, ClassSession[] | null>());
  // The dashboard builds a new array each render; poll again only when the classes change.
  const classes = crns.join(',');
  const current = useRef(classes);

  const load = useCallback(async () => {
    const ids = classes ? classes.split(',').map(Number) : [];
    const answers = await Promise.all(ids.map(sessionsOf));
    // An answer for a class list that has since changed would drop the new classes.
    if (current.current !== classes) return;
    setSessions((last) => afterPoll(last, ids, answers));
  }, [classes]);

  useEffect(() => {
    current.current = classes;
    load();
  }, [classes, load]);

  usePollWhileVisible(true, load, POLL_MS);

  return sessions;
}
