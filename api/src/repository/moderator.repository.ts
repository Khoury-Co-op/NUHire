import { DbClient } from '../config/database';

export interface ModeratorRepository {
  /** Whether `adminEmail` is the professor on the Moderator row for this CRN. */
  teaches(adminEmail: string, classId: number): Promise<boolean>;
}

export function createModeratorRepository(db: DbClient): ModeratorRepository {
  return {
    // Compared in MySQL, not in JS, so the email matches under the column's
    // case-insensitive collation: a professor whose login differs from their
    // Moderator row only in case is still let into their class.
    teaches: async (adminEmail, classId) =>
      (await db.moderator.findFirst({
        where: { crn: classId, admin_email: adminEmail },
        select: { id: true },
      })) !== null,
  };
}
