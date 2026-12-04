import { DbClient } from '../config/database';
import { InterviewRater, InterviewVerdict, Verdict, VERDICTS } from '../models/InterviewVerdict';
import { withUniqueRetry } from './writes';

/**
 * The 1 to 10 score each verdict writes to all four of `InterviewPage`'s
 * question columns. The offer page, the debrief, present mode and the seed
 * still read those numbers, so a verdict lands where a slider rating did: a
 * Strong candidate totals 36 like four 9s, a Weak one 12 like four 3s. This
 * table is the only place the mapping lives.
 */
export const VERDICT_SCORE: Record<Verdict, number> = { strong: 9, mixed: 6, weak: 3 };

export interface InterviewRatingsRepository {
  /**
   * Saves the student's call on a candidate, replacing any earlier one, so a
   * retried or changed save leaves exactly one row.
   */
  save(rater: InterviewRater, rating: InterviewVerdict & { verdict: Verdict }): Promise<void>;
  /** The student's saved calls in their current group, in no particular order. */
  listMine(rater: InterviewRater): Promise<InterviewVerdict[]>;
}

const isVerdict = (value: unknown): value is Verdict =>
  (VERDICTS as readonly unknown[]).includes(value);

// heard is a JSON column, so anything a hand-edited row holds comes back here.
const asHeard = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export function createInterviewRatingsRepository(db: DbClient): InterviewRatingsRepository {
  return {
    save: async ({ studentId, groupId, classId }, { candidate_id, verdict, heard }) => {
      const score = VERDICT_SCORE[verdict];
      const numbers = { question1: score, question2: score, question3: score, question4: score };
      // The unique key is (student_id, candidate_id), so a student moved to
      // another group updates their old row. Moving group_id and class with it
      // keeps the rating visible to the group they are in now.
      await withUniqueRetry(() =>
        db.interviewPage.upsert({
          where: { student_id_candidate_id: { student_id: studentId, candidate_id } },
          create: {
            student_id: studentId,
            candidate_id,
            group_id: groupId,
            class: classId,
            verdict,
            heard,
            ...numbers,
          },
          update: { group_id: groupId, class: classId, verdict, heard, ...numbers },
        })
      );
    },

    listMine: async ({ studentId, groupId, classId }) => {
      const rows = await db.interviewPage.findMany({
        where: { student_id: studentId, group_id: groupId, class: classId },
        select: { candidate_id: true, verdict: true, heard: true },
      });
      return rows.map((row) => ({
        candidate_id: row.candidate_id,
        verdict: isVerdict(row.verdict) ? row.verdict : null,
        heard: asHeard(row.heard),
      }));
    },
  };
}
