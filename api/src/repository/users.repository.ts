import { DbClient } from '../config/database';
import { GroupKey } from '../models/GroupKey';
import { User } from '../models/User';
import { compareAndSet, withUniqueRetry } from './writes';

export interface UsersRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: number): Promise<User | null>;
  /** The row a first Keycloak login creates: on no roster yet, so 'none'. Returns the existing row if a parallel login made it first. */
  createFromLogin(email: string, name: { firstName: string; lastName: string }): Promise<User>;
  /**
   * Puts a roster student in a group, creating their row if they have not
   * logged in yet. 'inserted' if the row is new, 'updated' if it was there.
   */
  assignToGroup(email: string, group: GroupKey): Promise<'inserted' | 'updated'>;
}

// These return the whole row, because the session user is the whole row and
// `GET /auth/user` sends it to the browser as it is.
export function createUsersRepository(db: DbClient): UsersRepository {
  return {
    findByEmail: (email) => db.users.findUnique({ where: { email } }),

    findById: (id) => db.users.findUnique({ where: { id } }),

    createFromLogin: (email, { firstName, lastName }) =>
      withUniqueRetry(async () => {
        const existing = await db.users.findUnique({ where: { email } });
        return (
          existing ??
          db.users.create({
            data: { email, f_name: firstName, l_name: lastName, affiliation: 'none' },
          })
        );
      }),

    // A student who logs in before the roster is imported already has a row
    // with affiliation 'none' (the Keycloak callback creates it), and signup
    // only completes for a row on a roster, so 'none' becomes 'student'. Any
    // other affiliation is kept, in case the professor's own address is in the
    // file, but the row still moves to the group.
    assignToGroup: (email, { groupId, classId }) =>
      withUniqueRetry(async () => {
        const placed = { class: classId, group_id: groupId };
        const outcome = await compareAndSet(db.users, {
          key: { email },
          when: { affiliation: 'none' },
          create: { email, ...placed, affiliation: 'student' },
          update: { ...placed, affiliation: 'student' },
        });
        if (outcome === 'unchanged') await db.users.update({ where: { email }, data: placed });
        return outcome === 'created' ? 'inserted' : 'updated';
      }),
  };
}
