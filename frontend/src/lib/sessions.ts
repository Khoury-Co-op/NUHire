import type { ClassSession } from '@/types';

/**
 * A class's sessions as the dashboard knows them: undefined until the first
 * answer, null when it failed and nothing loaded before.
 */
export type SessionsState = ClassSession[] | null | undefined;

export const liveSession = (sessions: SessionsState) => sessions?.find((s) => s.status === 'live');

/**
 * Every class's ended sessions, newest first. Unknown while any class is
 * still loading, and failed if any class failed, so the list is never a
 * silent subset.
 */
export function pastSessions(byClass: SessionsState[]): SessionsState {
  if (byClass.some((sessions) => sessions === undefined)) return undefined;
  if (byClass.some((sessions) => sessions === null)) return null;
  return byClass
    .flatMap((sessions) => sessions ?? [])
    .filter((s) => s.status === 'ended')
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.id - a.id);
}

/**
 * The sessions to show after a poll. A class whose poll failed keeps its last
 * answer, so one dropped request does not blank it; a class no longer listed
 * is dropped.
 */
export function afterPoll(
  last: Map<number, ClassSession[] | null>,
  crns: number[],
  answers: (ClassSession[] | null)[]
): Map<number, ClassSession[] | null> {
  return new Map(crns.map((crn, i) => [crn, answers[i] ?? last.get(crn) ?? null]));
}
