import { DbClient } from '../config/database';
import { GroupKey } from '../models/GroupKey';

export interface GroupsRepository {
  /** Whether the professor has started this group. False when it has no GroupsInfo row. */
  isStarted(group: GroupKey): Promise<boolean>;
}

export function createGroupsRepository(db: DbClient): GroupsRepository {
  return {
    isStarted: async ({ groupId, classId }) => {
      const group = await db.groupsInfo.findFirst({
        where: { class_id: classId, group_id: groupId },
        select: { started: true },
      });
      return group?.started === 1;
    },
  };
}
