import { DbClient } from '../config/database';
import { Progress_step } from '../generated/prisma/client';
import { GroupKey } from '../models/GroupKey';

export interface ProgressRepository {
  /** The step `email` has reached in this class and group, or 'none' if they have no row there. */
  stepIn(email: string, group: GroupKey): Promise<Progress_step>;
}

export function createProgressRepository(db: DbClient): ProgressRepository {
  return {
    stepIn: async (email, { groupId, classId }) => {
      const row = await db.progress.findFirst({
        where: { email, crn: classId, group_id: groupId },
        select: { step: true },
      });
      return row?.step ?? 'none';
    },
  };
}
