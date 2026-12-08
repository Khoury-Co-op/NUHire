/** The interview screen's call on a candidate. */
export const VERDICTS = ['strong', 'mixed', 'weak'] as const;

export type Verdict = (typeof VERDICTS)[number];

/** One student's saved call on one candidate, from a row of `InterviewPage`. */
export interface InterviewVerdict {
  candidate_id: number;
  /** Null on a rating saved before verdicts existed, which has only the 1 to 10 numbers. */
  verdict: Verdict | null;
  /** The job qualifications the student heard in the interview. */
  heard: string[];
}

/** Who saves a rating: always the session's student, never ids from the body. */
export interface InterviewRater {
  studentId: number;
  groupId: number;
  classId: number;
}
