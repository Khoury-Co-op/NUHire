'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import type { JobScreening } from '@/types';
import { SCREENING_POLL_MS } from './useScreeningResults';
import { usePollWhileVisible } from './usePollWhileVisible';

/** Why the class's results could not be shown: refused (403), or anything else. */
export type ClassScreeningError = 'forbidden' | 'failed';

/** A class's results, as GET /screening/class/:classId sends them, or an error. */
export async function loadClassScreening(
  classId: string
): Promise<{ jobs: JobScreening[] | null; error: ClassScreeningError | null }> {
  try {
    const response = await fetch(`${API_BASE_URL}/screening/class/${encodeURIComponent(classId)}`, {
      credentials: 'include',
    });
    if (response.status === 401 || response.status === 403) {
      return { jobs: null, error: 'forbidden' };
    }
    if (!response.ok) return { jobs: null, error: 'failed' };
    return { jobs: (await response.json()) as JobScreening[], error: null };
  } catch (err) {
    console.error(`Could not load the screener results for class ${classId}:`, err);
    return { jobs: null, error: 'failed' };
  }
}

/** Queues a posting's failed screens again. How many, or null if the request failed. */
export async function retryFailedScreens(classId: string, jobId: number): Promise<number | null> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/screening/class/${encodeURIComponent(classId)}/jobs/${jobId}/retry`,
      { method: 'POST', credentials: 'include' }
    );
    if (!response.ok) return null;
    const body = (await response.json()) as { requeued: number };
    return body.requeued;
  } catch (err) {
    console.error(`Could not retry the failed screens for job ${jobId}:`, err);
    return null;
  }
}

/**
 * A class's screener results for its professor, refreshed while any screen is
 * still pending and the tab is visible. A failed refresh keeps the results
 * already on screen.
 */
export function useClassScreening(classId: string) {
  const [jobs, setJobs] = useState<JobScreening[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ClassScreeningError | null>(null);

  const refetch = useCallback(async () => {
    if (!classId) return;
    const result = await loadClassScreening(classId);
    if (result.jobs) setJobs(result.jobs);
    setError(result.error);
    setLoading(false);
  }, [classId]);

  useEffect(() => {
    setJobs(null);
    setError(null);
    if (!classId) return;
    setLoading(true);
    refetch();
  }, [classId, refetch]);

  const pending = jobs?.some((job) => job.counts.pending > 0) ?? false;
  usePollWhileVisible(pending, refetch, SCREENING_POLL_MS);

  return { jobs, loading, error, refetch };
}
