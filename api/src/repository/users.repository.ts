import { DbClient } from '../config/database';
import { User } from '../models/User';

export interface UsersRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: number): Promise<User | null>;
  /** The row a first Keycloak login creates: on no roster yet, so 'none'. */
  createFromLogin(email: string, name: { firstName: string; lastName: string }): Promise<User>;
}

// These return the whole row, because the session user is the whole row and
// `GET /auth/user` sends it to the browser as it is.
export function createUsersRepository(db: DbClient): UsersRepository {
  return {
    findByEmail: (email) => db.users.findUnique({ where: { email } }),

    findById: (id) => db.users.findUnique({ where: { id } }),

    createFromLogin: (email, { firstName, lastName }) =>
      db.users.create({
        data: { email, f_name: firstName, l_name: lastName, affiliation: 'none' },
      }),
  };
}
