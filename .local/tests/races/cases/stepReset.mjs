// stepReset.repository.ts: a professor's double click on Reset, or the same
// group reset from two tabs. Each reset is one transaction that deletes and
// moves the same rows, so the writers can deadlock; every one must still
// finish, and the group must end up reset exactly once.

import { WRITERS, expectCounts, inRaceRange } from '../harness.mjs';

const GROUP_ID = 1;
const emailOf = (classId, n) => `race-reset-${classId}-${n}@example.edu`;

export default {
  async cleanup(db) {
    await db.progress.deleteMany({ where: { crn: inRaceRange } });
    await db.offers.deleteMany({ where: { class_id: inRaceRange } });
    await db.group_Vote_Round.deleteMany({ where: { class: inRaceRange } });
  },

  cases: [
    {
      name: 'stepReset.reset',
      // Two members at interview and two already at offer, with the offer and
      // the final-pick vote that made it.
      setup: async ({ db }, classId) => {
        await db.progress.createMany({
          data: ['interview', 'interview', 'offer', 'offer'].map((step, n) => ({
            crn: classId,
            group_id: GROUP_ID,
            step,
            email: emailOf(classId, n),
          })),
        });
        await db.offers.create({
          data: { class_id: classId, group_id: GROUP_ID, candidate_id: 1, status: 'pending' },
        });
        await db.group_Vote_Round.create({
          data: {
            class: classId,
            group_id: GROUP_ID,
            kind: 'final_pick',
            round: 1,
            options: [1, 2],
            status: 'decided',
            winners: [1],
            opened_at: new Date(),
          },
        });
      },
      write: async ({ db, repository }, classId) => {
        const result = await repository('stepReset')
          .createStepResetRepository(db)
          .reset({ groupId: GROUP_ID, classId }, 'interview');
        return result.status;
      },
      check: async ({ db }, classId, labels) => {
        const [offers, rounds, steps] = await Promise.all([
          db.offers.count({ where: { class_id: classId } }),
          db.group_Vote_Round.count({ where: { class: classId } }),
          db.progress.findMany({ where: { crn: classId }, select: { step: true } }),
        ]);
        const ahead = steps.filter((row) => row.step !== 'interview').length;
        return [
          // Resetting an already-reset group is a no-op, so every writer succeeds.
          ...expectCounts(labels, { reset: WRITERS }),
          ...(offers === 0 ? [] : [`${offers} offer left behind`]),
          ...(rounds === 0 ? [] : [`${rounds} final-pick round left behind`]),
          ...(ahead === 0 ? [] : [`${ahead} member still past interview`]),
        ];
      },
    },
  ],
};
