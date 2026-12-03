// session.repository.ts: a professor's double click on Start or End, or the same
// class open in several tabs. A class may have one live session, and the
// database is what enforces it.

import { WRITERS, expectCounts, inRaceRange } from '../harness.mjs';

const sessions = (repository, db) => repository('session').createSessionRepository(db);

// Class_Sessions' class_id is a foreign key to Moderator.
const classWithAProfessor = (db, classId) =>
  db.moderator.create({ data: { crn: classId, admin_email: 'race@example.edu' } });

export default {
  async cleanup(db) {
    // Sessions cascade from the class.
    await db.moderator.deleteMany({ where: { crn: inRaceRange } });
  },

  cases: [
    {
      name: 'sessions.start',
      setup: ({ db }, classId) => classWithAProfessor(db, classId),
      write: async ({ db, repository }, classId) =>
        (await sessions(repository, db).start(classId, 'self')) ? 'started' : 'refused',
      check: async ({ db }, classId, labels) => {
        const live = await db.class_Sessions.count({
          where: { class_id: classId, status: 'live' },
        });
        return [
          ...expectCounts(labels, { started: 1, refused: WRITERS - 1 }),
          ...(live === 1 ? [] : [`expected 1 live session, found ${live}`]),
        ];
      },
    },
    {
      name: 'sessions.end',
      setup: async ({ db, repository }, classId) => {
        await classWithAProfessor(db, classId);
        await sessions(repository, db).start(classId, 'self');
      },
      write: async ({ db, repository }, classId) =>
        (await sessions(repository, db).end(classId)) ? 'ended' : 'none live',
      check: async ({ db }, classId, labels) => {
        const rows = await db.class_Sessions.findMany({ where: { class_id: classId } });
        return [
          ...expectCounts(labels, { ended: 1, 'none live': WRITERS - 1 }),
          // Ended, not deleted: the session stays as a past one.
          ...(rows.length === 1 && rows[0].status === 'ended' && rows[0].ended_at
            ? []
            : [`expected one ended session with an end time, found ${JSON.stringify(rows)}`]),
        ];
      },
    },
  ],
};
