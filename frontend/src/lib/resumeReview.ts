import type { Resume } from '@/types';

export type Decision = 'yes' | 'no';

/** A student's calls so far, by resume id. A resume with no entry is not reviewed. */
export type Decisions = Record<number, Decision>;

export type SavedVote = Pick<Resume, 'group_id' | 'class' | 'resume_number' | 'vote'>;

// The rows GET /resume/student/:id returns span every group and section the
// student has been in, and resumes the class has since removed.
export function decisionsFromRows(
  rows: SavedVote[],
  resumeIds: number[],
  groupId: number,
  classId: number
): Decisions {
  const shown = new Set(resumeIds);
  const decisions: Decisions = {};
  for (const row of rows) {
    if (row.group_id !== groupId || row.class !== classId) continue;
    if (!shown.has(row.resume_number) || row.vote === 'unanswered') continue;
    decisions[row.resume_number] = row.vote;
  }
  return decisions;
}

/** The next resume without a call after `fromIndex`, wrapping round; null when every one has one. */
export function nextUndecided(
  resumeIds: number[],
  decisions: Decisions,
  fromIndex: number
): number | null {
  for (let step = 1; step <= resumeIds.length; step++) {
    const index = (fromIndex + step) % resumeIds.length;
    if (!decisions[resumeIds[index]]) return index;
  }
  return null;
}

export type ResumeStatus = 'current' | 'advanced' | 'rejected' | 'unreviewed';

export const STATUS_LABEL: Record<ResumeStatus, string> = {
  current: 'Reviewing now',
  advanced: 'Advanced',
  rejected: 'Rejected',
  unreviewed: 'Not reviewed',
};

export function resumeStatus(decision: Decision | undefined, isCurrent: boolean): ResumeStatus {
  if (isCurrent) return 'current';
  if (decision === 'yes') return 'advanced';
  if (decision === 'no') return 'rejected';
  return 'unreviewed';
}

type ShortcutKey = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat'> & {
  target: EventTarget | null;
};

const isTyping = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName);
};

// Typing an "a" into a note must not cast a call, and a held key must not cast several.
export function shortcutFor(event: ShortcutKey): Decision | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return null;
  if (isTyping(event.target)) return null;
  const key = event.key.toLowerCase();
  if (key === 'a') return 'yes';
  if (key === 'r') return 'no';
  return null;
}
