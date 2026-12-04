import { DbClient } from '../config/database';
import { GroupKey } from '../models/GroupKey';
import { RosterStudent } from '../models/RosterStudent';

export interface GroupsRepository {
  /** Whether the professor has started this group. False when it has no GroupsInfo row. */
  isStarted(group: GroupKey): Promise<boolean>;
  /** The class's students. A professor whose `class` points here is not one. */
  roster(classId: number): Promise<RosterStudent[]>;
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
    roster: (classId) =>
      db.users.findMany({
        where: { class: classId, affiliation: 'student' },
        select: { id: true, email: true, f_name: true, l_name: true, group_id: true },
      }),
  };
}
