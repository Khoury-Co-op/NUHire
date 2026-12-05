'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import {
  decisionsFromRows,
  type Decision,
  type Decisions,
  type SavedVote,
} from '@/lib/resumeReview';

// The server is the record of a student's calls. A call shows as made only once
// its row is saved, so the screen can never run ahead of what the barrier sees.
export function useResumeDecisions(
  userId: number | undefined,
  groupId: number | undefined,
  classId: number | undefined,
  resumeIds: number[] | null
) {
  const [decisions, setDecisions] = useState<Decisions | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState<Decision | null>(null);

  // Null when the server could not be reached, which is "unknown", not "none".
  const fetchSaved = useCallback(async (): Promise<Decisions | null> => {
    if (!userId || !groupId || !classId || !resumeIds) return null;
    try {
      const response = await fetch(`${API_BASE_URL}/resume/student/${userId}`, {
        credentials: 'include',
      });
      if (!response.ok) return null;
      const rows = (await response.json()) as SavedVote[];
      return decisionsFromRows(rows, resumeIds, groupId, classId);
    } catch (err) {
      console.error('Failed to read saved resume calls:', err);
      return null;
    }
  }, [userId, groupId, classId, resumeIds]);

  useEffect(() => {
    if (!resumeIds) return;
    let current = true;
    fetchSaved().then((saved) => {
      if (!current) return;
      setLoadFailed(saved === null);
      setDecisions(saved ?? {});
    });
    return () => {
      current = false;
    };
  }, [fetchSaved, resumeIds]);

  const save = async (resumeId: number, vote: Decision, timespent: number): Promise<boolean> => {
    if (!userId || !groupId || !classId) return false;
    setSaving(vote);
    try {
      const response = await fetch(`${API_BASE_URL}/resume/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          student_id: String(userId),
          group_id: groupId,
          class: classId,
          timespent,
          resume_number: resumeId,
          vote,
        }),
      });
      if (!response.ok) {
        console.error('Resume call not saved:', response.status);
        return false;
      }
      setDecisions((prev) => ({ ...prev, [resumeId]: vote }));
      return true;
    } catch (err) {
      console.error('Network error saving resume call:', err);
      return false;
    } finally {
      setSaving(null);
    }
  };

  return { decisions, loadFailed, saving, save, fetchSaved, setDecisions };
}
