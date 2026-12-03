// classCode.repository.ts: a professor's page asking for the class code twice
// on load, or several tabs regenerating it at once.

import { WRITERS, expectCounts, inRaceRange } from '../harness.mjs';

const codes = (repository, db) => repository('classCode').createClassCodeRepository(db);

// ClassCodes.crn is a foreign key to Moderator.
const classWithAProfessor = (db, classId) =>
  db.moderator.create({ data: { crn: classId, admin_email: 'race@example.edu' } });

export default {
  async cleanup(db) {
    // Codes cascade from the class.
    await db.moderator.deleteMany({ where: { crn: inRaceRange } });
  },

  cases: [
    {
      name: 'classCodes.getOrCreate',
      setup: ({ db }, classId) => classWithAProfessor(db, classId),
      write: async ({ db, repository }, classId) => codes(repository, db).getOrCreate(classId),
      check: async ({ db }, classId, labels) => {
        const rows = await db.classCodes.findMany({ where: { crn: classId } });
        const shown = new Set(labels);
        return [
          ...expectCounts(labels, {}),
          ...(rows.length === 1 ? [] : [`expected 1 code row, found ${rows.length}`]),
          // Every tab shows the code that is stored, never a dead one.
          ...(shown.size === 1 && shown.has(rows[0]?.code)
            ? []
            : [`writers were shown ${[...shown].join(', ')}, stored ${rows[0]?.code}`]),
        ];
      },
    },
    {
      name: 'classCodes.replace',
      setup: ({ db }, classId) => classWithAProfessor(db, classId),
      write: async ({ db, repository }, classId) => {
        await codes(repository, db).replace(classId);
        return 'replaced';
      },
      check: async ({ db }, classId, labels) => {
        const rows = await db.classCodes.findMany({ where: { crn: classId } });
        return [
          ...expectCounts(labels, { replaced: WRITERS }),
          ...(rows.length === 1 ? [] : [`expected 1 code row, found ${rows.length}`]),
        ];
      },
    },
  ],
};
