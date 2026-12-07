// offerGate.repository.ts: several professors, or one double click, releasing
// the same group's make-offer gate at once.

import { WRITERS, expectCounts, inRaceRange } from '../harness.mjs';

const GROUP_ID = 1;
const MEMBERS = 2;

const email = (classId, n) => `race-gate-${classId}-${n}@example.test`;

export default {
  async cleanup(db) {
    // Step_Completion rows cascade from the students.
    await db.users.deleteMany({ where: { class: inRaceRange } });
    await db.progress.deleteMany({ where: { crn: inRaceRange } });
  },

  cases: [
    {
      name: 'offerGate.release',
      setup: async ({ db }, classId) => {
        for (let n = 1; n <= MEMBERS; n++) {
          await db.users.create({
            data: {
              email: email(classId, n),
              affiliation: 'student',
              class: classId,
              group_id: GROUP_ID,
            },
          });
          await db.progress.create({
            data: { email: email(classId, n), crn: classId, group_id: GROUP_ID, step: 'offer' },
          });
        }
      },
      write: async ({ db, repository }, classId) =>
        (
          await repository('offerGate')
            .createOfferGateRepository(db)
            .release({ groupId: GROUP_ID, classId })
        ).result,
      check: async ({ db }, classId, labels) => {
        const rows = await db.step_Completion.count({
          where: { class: classId, group_id: GROUP_ID, step: 'offer' },
        });
        return [
          ...expectCounts(labels, { released: WRITERS }),
          ...(rows === MEMBERS ? [] : [`expected ${MEMBERS} offer completions, found ${rows}`]),
        ];
      },
    },
  ],
};
