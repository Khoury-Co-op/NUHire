'use client';

import { useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import type { InterviewCandidate, Resume, User } from '@/types';

const FETCH_TIMEOUT_MS = 8000;
// The group shortlists four; more would be a bad Resume.checked row.
const MAX_CANDIDATES = 4;

type ResumeChoice = Pick<Resume, 'resume_number' | 'checked'>;

interface CandidateWithFile {
  resume_id: number;
  title: string | null;
  interview: string | null;
  f_name: string | null;
  l_name: string | null;
}

async function loadCandidate(resumeId: number): Promise<InterviewCandidate | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/candidates/resume-with-file/${resumeId}`, {
      credentials: 'include',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Candidate failed with ${response.status}`);
    const data: CandidateWithFile = await response.json();
    const name =
      [data.f_name, data.l_name].filter(Boolean).join(' ') ||
      data.title ||
      `Candidate ${data.resume_id}`;
    return { resume_id: data.resume_id, name, video_path: data.interview ?? '' };
  } catch (err) {
    console.error(`Error fetching candidate for resume ${resumeId}:`, err);
    return null;
  }
}

// The candidates the group advanced, in shortlist order. `candidates` is null
// until they arrive; a candidate whose details fail to load is left out rather
// than blocking the rest.
export function useInterviewCandidates(user: User | null) {
  const [candidates, setCandidates] = useState<InterviewCandidate[] | null>(null);
  const [failed, setFailed] = useState(false);
  const groupId = user?.group_id;
  const classId = user?.class;

  useEffect(() => {
    if (!groupId || !classId) return;
    // A reply for a group the student has since left must not land.
    let current = true;
    setFailed(false);

    (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/resume/group/${groupId}?class=${classId}`, {
          credentials: 'include',
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`Resumes failed with ${response.status}`);
        const rows: ResumeChoice[] = await response.json();
        const shortlisted = [
          ...new Set(rows.filter((row) => row.checked === 1).map((row) => row.resume_number)),
        ];
        const loaded = await Promise.all(shortlisted.map(loadCandidate));
        const found = loaded.filter((c): c is InterviewCandidate => c !== null);
        if (current) setCandidates(found.slice(0, MAX_CANDIDATES));
      } catch (err) {
        console.error('Error fetching interviews:', err);
        if (current) setFailed(true);
      }
    })();

    return () => {
      current = false;
    };
  }, [groupId, classId]);

  return { candidates, failed };
}
