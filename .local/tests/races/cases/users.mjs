// users.repository.ts: a professor's roster import puts every student in a
// group at once, and a student can be imported twice or log in mid-import.

import { WRITERS, expectCounts, inRaceRange } from '../harness.mjs';

const assign = (repository, db, classId, groupId) =>
  repository('users')
    .createUsersRepository(db)
    .assignToGroup(`race-${classId}@example.edu`, { groupId, classId });

// Users.class is not a foreign key, so the rows are found by class alone.
const oneRow = async (db, classId) => {
  const rows = await db.users.findMany({ where: { class: classId } });
  if (rows.length !== 1) return [`expected 1 user row, found ${rows.length}`];
  const [row] = rows;
  return row.affiliation === 'student' && row.group_id >= 0 && row.group_id < WRITERS
    ? []
    : [`row is ${row.affiliation} in group ${row.group_id}`];
};

export default {
  async cleanup(db) {
    // A 'none' row whose writes all failed is still classless.
    await db.users.deleteMany({
      where: { email: { startsWith: 'race-' }, OR: [{ class: inRaceRange }, { class: null }] },
    });
  },

  cases: [
    {
      name: 'users.assignToGroup: a student not yet logged in, imported by many at once',
      write: ({ db, repository }, classId, i) => assign(repository, db, classId, i),
      check: async ({ db }, classId, labels) => [
        ...expectCounts(labels, { inserted: 1, updated: WRITERS - 1 }),
        ...(await oneRow(db, classId)),
      ],
    },
    {
      name: "users.assignToGroup: a first login's 'none' row, imported by many at once",
      setup: ({ db }, classId) =>
        db.users.create({ data: { email: `race-${classId}@example.edu`, affiliation: 'none' } }),
      write: ({ db, repository }, classId, i) => assign(repository, db, classId, i),
      check: async ({ db }, classId, labels) => [
        ...expectCounts(labels, { updated: WRITERS }),
        ...(await oneRow(db, classId)),
      ],
    },
  ],
};
