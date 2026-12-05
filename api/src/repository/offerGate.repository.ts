import { PrismaDb } from '../config/database';
import { leftmostStep } from '../config/steps';
import { GroupKey } from '../models/GroupKey';
import { insertIfAbsent, withUniqueRetry } from './writes';

const OFFER_STEP = 'offer';

export type OfferGateRelease =
  { result: 'released' } | { result: 'noRoster' } | { result: 'wrongStep'; currentStep: string };

export interface OfferGateRepository {
  /**
   * Marks make offer done for every member of a group that is at make offer.
   * The group's step is its slowest member's, as getProgress shows the professor.
   */
  release(group: GroupKey): Promise<OfferGateRelease>;
}

// Takes PrismaDb because release opens a transaction, which a transaction client cannot.
export function createOfferGateRepository(db: PrismaDb): OfferGateRepository {
  return {
    // The step is read in the same transaction as the write, so the decision
    // is made on the step the release is recorded against.
    release: ({ groupId, classId }) =>
      withUniqueRetry(() =>
        db.$transaction(async (tx): Promise<OfferGateRelease> => {
          const members = await tx.users.findMany({
            where: { group_id: groupId, class: classId, affiliation: 'student' },
            select: { id: true },
          });
          if (members.length === 0) return { result: 'noRoster' };

          const progress = await tx.progress.findMany({
            where: { crn: classId, group_id: groupId },
            select: { step: true },
          });
          const currentStep = leftmostStep(progress.map((row) => row.step ?? 'none'));
          if (currentStep !== OFFER_STEP) return { result: 'wrongStep', currentStep };

          // A completion that already exists keeps the time it really happened.
          const completedAt = new Date();
          for (const member of members) {
            await insertIfAbsent(tx.step_Completion, {
              student_id: member.id,
              class: classId,
              group_id: groupId,
              step: OFFER_STEP,
              completed_at: completedAt,
            });
          }
          return { result: 'released' };
        })
      ),
  };
}
