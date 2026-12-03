/**
 * How a session is paced. Stored when it starts; what each value does is
 * enforced elsewhere.
 */
export const SESSION_MODES = ['instructor', 'self'] as const;
export type SessionMode = (typeof SESSION_MODES)[number];

export function isSessionMode(value: unknown): value is SessionMode {
  return SESSION_MODES.some((mode) => mode === value);
}

/** One run of the activity in a class. A class has at most one live session. */
export interface ClassSession {
  id: number;
  classId: number;
  status: 'live' | 'ended';
  mode: SessionMode;
  startedAt: Date;
  endedAt: Date | null;
  /** When the professor first let students see this session's results; null while hidden. */
  resultsReleasedAt: Date | null;
}

/** What releasing a session's results did. Only the class's newest session can be released. */
export type ReleaseOutcome = 'released' | 'missing' | 'not_latest';
