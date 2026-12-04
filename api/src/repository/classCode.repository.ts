import { PrismaDb } from '../config/database';
import { generateClassCode } from '../config/classCode';
import { insertIfAbsent, withUniqueRetry } from './writes';

// A code collision is about one in 900 million per new code, so a few tries
// only guard against bad luck; running out means something is wrong.
const MAX_CODE_ATTEMPTS = 5;

export interface ClassCodeRepository {
  /** The class's code, made the first time anyone asks for it. */
  getOrCreate(classId: number): Promise<string>;
  /** A new code for the class. The old one stops working. */
  replace(classId: number): Promise<string>;
  /** The class a code belongs to, or null for a code nobody holds. */
  findClass(code: string): Promise<number | null>;
  /** Give a user the student role without moving them. */
  makeStudent(userId: number): Promise<void>;
  /**
   * Move a user into a class as an ungrouped student, out of their old group.
   * Their group's confirmations and step completions go, since they describe
   * the group being left. Their votes, ratings and notes stay.
   */
  moveToClass(userId: number, classId: number): Promise<void>;
}

// Takes PrismaDb, not DbClient, because moveToClass opens a transaction.
export function createClassCodeRepository(db: PrismaDb): ClassCodeRepository {
  const findCode = async (classId: number) =>
    (await db.classCodes.findUnique({ where: { crn: classId }, select: { code: true } }))?.code;

  return {
    getOrCreate: async (classId) => {
      const existing = await findCode(classId);
      if (existing) return existing;

      for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
        const code = generateClassCode();
        if (await insertIfAbsent(db.classCodes, { crn: classId, code, created_at: new Date() })) {
          return code;
        }
        // Skipped: either another request made this class's code first (a page
        // that fetches twice on load), so show that one rather than a dead code,
        // or the new code was already taken, so try another.
        const made = await findCode(classId);
        if (made) return made;
      }
      throw new Error(`Could not find an unused class code for ${classId}`);
    },

    // The code is drawn inside the retried write, so a collision with another
    // class's code retries with a fresh one.
    replace: (classId) =>
      withUniqueRetry(async () => {
        const code = generateClassCode();
        await db.classCodes.upsert({
          where: { crn: classId },
          create: { crn: classId, code, created_at: new Date() },
          update: { code, created_at: new Date() },
        });
        return code;
      }),

    findClass: async (code) =>
      (await db.classCodes.findUnique({ where: { code }, select: { crn: true } }))?.crn ?? null,

    makeStudent: async (userId) => {
      await db.users.update({ where: { id: userId }, data: { affiliation: 'student' } });
    },

    moveToClass: (userId, classId) =>
      withUniqueRetry(() =>
        db.$transaction(async (tx) => {
          await tx.groupConfirmations.deleteMany({ where: { student_id: userId } });
          await tx.step_Completion.deleteMany({ where: { student_id: userId } });
          // RESTAMP_ON_MOVE in group.controller.ts, as a professor's move does:
          // someone already present counts from now in their new group, and
          // someone never stamped stays unstamped.
          await tx.users.updateMany({
            where: { id: userId, present_at: { not: null } },
            data: { present_at: new Date() },
          });
          await tx.users.update({
            where: { id: userId },
            data: { class: classId, group_id: null, affiliation: 'student' },
          });
        })
      ),
  };
}
