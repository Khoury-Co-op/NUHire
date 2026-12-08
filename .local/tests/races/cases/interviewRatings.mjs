// interviewRatings.repository.ts: a student's Save & next sent again, from a
// double click or a retry after a dropped reply, while the first is still in
// flight. Every save must land, and the student must end up with one row for
// the candidate holding one writer's whole call.

import { RACE_CLASS_MIN, WRITERS, expectCounts, inRaceRange } from '../harness.mjs';

// The unique key is (student_id, candidate_id) with no class in it, so ids
// nothing real uses keep the upsert off a real student's row.
const STUDENT_ID = RACE_CLASS_MIN;
const CANDIDATE_ID = RACE_CLASS_MIN;
const GROUP_ID = 1;
const VERDICTS = ['strong', 'mixed', 'weak'];

export default {
  async cleanup(db) {
    await db.interviewPage.deleteMany({
      where: { OR: [{ class: inRaceRange }, { student_id: STUDENT_ID }] },
    });
  },

  cases: [
    {
      name: 'interviewRatings.save',
      // Each round starts with no row, so its writers all race the first insert.
      setup: async ({ db }) => {
        await db.interviewPage.deleteMany({ where: { student_id: STUDENT_ID } });
      },
      write: async ({ db, repository }, classId, i) => {
        await repository('interviewRatings')
          .createInterviewRatingsRepository(db)
          .save(
            { studentId: STUDENT_ID, groupId: GROUP_ID, classId },
            { candidate_id: CANDIDATE_ID, verdict: VERDICTS[i % 3], heard: [`writer ${i}`] }
          );
        return 'ok';
      },
      check: async ({ db, repository }, classId, labels) => {
        const rows = await db.interviewPage.findMany({ where: { student_id: STUDENT_ID } });
        const [row] = rows;
        const writer = Number(String(row?.heard?.[0]).replace('writer ', ''));
        const { VERDICT_SCORE } = repository('interviewRatings');
        // The verdict, the heard list and the numbers all from the same save.
        const whole =
          row?.class === classId &&
          row.verdict === VERDICTS[writer % 3] &&
          row.question1 === VERDICT_SCORE[row.verdict];
        return [
          ...expectCounts(labels, { ok: WRITERS }),
          ...(rows.length === 1 ? [] : [`${rows.length} rows for one student and candidate`]),
          ...(whole ? [] : [`saved row is ${JSON.stringify(row)}`]),
        ];
      },
    },
  ],
};
