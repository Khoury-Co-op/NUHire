'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { dropOtherUsersKeys, userScope } from '@/lib/userStorage';
import { callsFromRows, type Calls, type Draft } from '@/lib/interviewRating';
import type { InterviewCall, InterviewCandidate, Verdict } from '@/types';

const STORAGE_PREFIX = 'interviewStage';

const draftsKey = (userId: string) => `${userScope(STORAGE_PREFIX, userId)}drafts`;

function readDrafts(userId: string): Record<number, Draft> {
  try {
    const saved = localStorage.getItem(draftsKey(userId));
    return saved ? (JSON.parse(saved) as Record<number, Draft>) : {};
  } catch {
    return {};
  }
}

// A student's calls on the interview screen. The saved calls come from the
// server, which is the record; picks not saved yet are kept in localStorage
// per user, so a refresh does not lose them and a shared lab browser does not
// hand them to the next student.
export function useInterviewProgress(
  userId: number | undefined,
  candidates: InterviewCandidate[] | null
) {
  const [calls, setCalls] = useState<Calls | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  // The user whose drafts have been read back. Null until then, which stops
  // the save effect writing the empty initial drafts over the stored ones.
  const [storageUserId, setStorageUserId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const id = String(userId);
    dropOtherUsersKeys(STORAGE_PREFIX, id);
    setDrafts(readDrafts(id));
    setStorageUserId(id);
  }, [userId]);

  useEffect(() => {
    if (!storageUserId) return;
    localStorage.setItem(draftsKey(storageUserId), JSON.stringify(drafts));
  }, [storageUserId, drafts]);

  useEffect(() => {
    if (!userId || !candidates) return;
    let current = true;
    const ids = candidates.map((candidate) => candidate.resume_id);
    fetch(`${API_BASE_URL}/interview/my-votes`, { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error(`Loading saved calls failed with ${res.status}`);
        return res.json();
      })
      .then((rows: InterviewCall[]) => {
        if (current) setCalls(callsFromRows(rows, ids));
      })
      // The student can still make every call; a re-save replaces a lost one.
      .catch((err) => {
        console.error('Error loading saved interview calls:', err);
        if (current) {
          setCalls({});
          setLoadFailed(true);
        }
      });
    return () => {
      current = false;
    };
  }, [userId, candidates]);

  const setDraft = useCallback((candidateId: number, draft: Draft) => {
    setDrafts((prev) => ({ ...prev, [candidateId]: draft }));
  }, []);

  /** Saves the call and returns the calls with it, or null when the save failed. */
  const save = async (
    candidateId: number,
    verdict: Verdict,
    heard: string[]
  ): Promise<Calls | null> => {
    if (!calls || saving) return null;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/interview/rating`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidate_id: candidateId, verdict, heard }),
      });
      if (!res.ok) throw new Error(`Saving the call failed with ${res.status}`);
      const updated: Calls = {
        ...calls,
        [candidateId]: { candidate_id: candidateId, verdict, heard },
      };
      setCalls(updated);
      setDrafts((prev) => {
        const rest = { ...prev };
        delete rest[candidateId];
        return rest;
      });
      return updated;
    } catch (err) {
      console.error('Error saving interview call:', err);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const clearSavedProgress = useCallback(() => {
    if (storageUserId) localStorage.removeItem(draftsKey(storageUserId));
  }, [storageUserId]);

  return { calls, loadFailed, drafts, setDraft, save, saving, clearSavedProgress };
}
