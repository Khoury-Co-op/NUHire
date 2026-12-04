import type { InterviewCall, Verdict } from '@/types';

export const VERDICTS: readonly Verdict[] = ['strong', 'mixed', 'weak'];

export const VERDICT_LABEL: Record<Verdict, string> = {
  strong: 'Strong',
  mixed: 'Mixed',
  weak: 'Weak',
};

/** A student's saved calls so far, by candidate id. A candidate with no entry is not watched. */
export type Calls = Record<number, InterviewCall>;

/** What the student has picked for one candidate and not saved yet. */
export interface Draft {
  verdict: Verdict | null;
  heard: string[];
}

export const EMPTY_DRAFT: Draft = { verdict: null, heard: [] };

/** The saved calls for the candidates on screen; rows for any other candidate are dropped. */
export function callsFromRows(rows: InterviewCall[], candidateIds: number[]): Calls {
  const shown = new Set(candidateIds);
  const calls: Calls = {};
  for (const row of rows) {
    if (shown.has(row.candidate_id)) calls[row.candidate_id] = row;
  }
  return calls;
}

/** The position of the first candidate not yet rated, or the list length when every one is. */
export const firstUnratedIndex = (candidates: { resume_id: number }[], rated: number[]) => {
  const ratedIds = new Set(rated);
  const index = candidates.findIndex((candidate) => !ratedIds.has(candidate.resume_id));
  return index === -1 ? candidates.length : index;
};

/** The next candidate without a saved call after `fromIndex`, wrapping round; null when every one has one. */
export function nextUnwatched(
  candidateIds: number[],
  calls: Calls,
  fromIndex: number
): number | null {
  for (let step = 1; step <= candidateIds.length; step++) {
    const index = (fromIndex + step) % candidateIds.length;
    if (!calls[candidateIds[index]]) return index;
  }
  return null;
}

/**
 * What the form shows for a candidate: an unsaved pick first, then the saved
 * call, so going back to a watched candidate shows what was saved.
 */
export function draftFor(candidateId: number, drafts: Record<number, Draft>, calls: Calls): Draft {
  const saved = calls[candidateId];
  return (
    drafts[candidateId] ?? (saved ? { verdict: saved.verdict, heard: saved.heard } : EMPTY_DRAFT)
  );
}

export type CandidateStatus = 'current' | 'watched' | 'unwatched';

export const STATUS_LABEL: Record<CandidateStatus, string> = {
  current: 'Reviewing now',
  watched: 'Watched',
  unwatched: 'Not watched yet',
};

export function candidateStatus(saved: boolean, isCurrent: boolean): CandidateStatus {
  if (isCurrent) return 'current';
  return saved ? 'watched' : 'unwatched';
}

/** Whether the whole group has finished. A member who leaves mid-step can drop the total under the count. */
export const groupDone = (count: number, total: number) => total > 0 && count >= total;

/** A YouTube embed link with related videos and branding turned down; any other link as it is. */
export function embedUrl(url: string): string {
  if (!url.includes('/embed/')) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}rel=0&modestbranding=1&showinfo=0&controls=1`;
}
