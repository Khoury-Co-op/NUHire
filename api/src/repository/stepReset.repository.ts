import { DbClient, PrismaDb } from '../config/database';
import { STEP_ORDER, leftmostStep } from '../config/steps';
import { GroupKey } from '../models/GroupKey';
import {
  ResettableStep,
  StepResetPreview,
  StepWorkCounts,
  isResettableStep,
} from '../models/StepReset';
import { withUniqueRetry } from './writes';

export type StepResetResult =
  { status: 'reset'; erased: StepWorkCounts } | { status: 'not-current'; currentStep: string };

export interface StepResetRepository {
  /** What resetting `step` would erase, and where the group is now. */
  preview(group: GroupKey, step: ResettableStep): Promise<StepResetPreview>;
  /**
   * Erases the group's work on `step` and puts every member back at its start,
   * in one transaction. Refused unless `step` is the group's current step, so
   * no earlier step's work is touched and the group can follow the move. A
   * group with no students has no current step, so it is refused too.
   */
  reset(group: GroupKey, step: ResettableStep): Promise<StepResetResult>;
}

// One kind of row a step leaves behind. The preview and the reset both read
// this list, so what the professor is told cannot drift from what is erased.
interface StepWork {
  label: string;
  count(db: DbClient, group: GroupKey): Promise<number>;
  erase(db: DbClient, group: GroupKey): Promise<{ count: number }>;
}

interface CountAndDelete<Where> {
  count(args: { where: Where }): Promise<number>;
  deleteMany(args: { where: Where }): Promise<{ count: number }>;
}

// A table whose rows for the group are deleted outright. The where clause is
// written once, so the count and the delete cannot disagree.
function rowsOf<Where>(
  label: string,
  model: (db: DbClient) => CountAndDelete<Where>,
  where: (group: GroupKey) => Where
): StepWork {
  return {
    label,
    count: (db, group) => model(db).count({ where: where(group) }),
    erase: (db, group) => model(db).deleteMany({ where: where(group) }),
  };
}

const inGroup = ({ groupId, classId }: GroupKey) => ({ group_id: groupId, class: classId });

// The group's vote rounds of one kind. A decided round is what the shortlist
// and the offer are read from, so leaving it would keep the old result and
// stop the group voting again. Deleting a round deletes its ballots.
const voteRounds = (label: string, kind: 'resume_review' | 'final_pick') =>
  rowsOf(
    label,
    (db) => db.group_Vote_Round,
    (group: GroupKey) => ({ ...inGroup(group), kind })
  );

const STEP_WORK: Record<ResettableStep, StepWork[]> = {
  res_1: [rowsOf('resume votes', (db) => db.resume, inGroup)],
  // The group's shortlist is `Resume.checked`. The votes under it are the solo
  // review's, so they stay.
  res_2: [
    {
      label: 'shortlisted resumes',
      count: (db, group) => db.resume.count({ where: { ...inGroup(group), checked: true } }),
      erase: (db, group) =>
        db.resume.updateMany({
          where: { ...inGroup(group), checked: true },
          data: { checked: false },
        }),
    },
    rowsOf('shortlist confirmations', (db) => db.groupConfirmations, inGroup),
    voteRounds('shortlist vote rounds', 'resume_review'),
  ],
  interview: [
    rowsOf('interview ratings', (db) => db.interviewPage, inGroup),
    // `Interview_Status.group_id` is a varchar.
    rowsOf(
      'interview progress',
      (db) => db.interview_Status,
      ({ groupId, classId }) => ({ group_id: String(groupId), class: classId })
    ),
    rowsOf('curveball interview results', (db) => db.interviewPopup, inGroup),
  ],
  offer: [
    rowsOf(
      'offers',
      (db) => db.offers,
      ({ groupId, classId }) => ({ group_id: groupId, class_id: classId })
    ),
    voteRounds('final pick vote rounds', 'final_pick'),
  ],
};

const fromStepOn = (step: ResettableStep) => STEP_ORDER.slice(STEP_ORDER.indexOf(step));

// The current step is the group's leftmost, so a member can already be past it
// with later work, such as a shortlist confirmation after the resume barrier
// opens. That member comes back to the step too, so their later work goes with
// it; left behind it would count when the group gets there again.
const workFromStepOn = (step: ResettableStep) =>
  fromStepOn(step)
    .filter(isResettableStep)
    .flatMap((s) => STEP_WORK[s]);

// The same reduction getProgress and forceAdvance use, so this agrees with the
// step the professor's dashboard shows.
async function currentStep(db: DbClient, { groupId, classId }: GroupKey): Promise<string> {
  const rows = await db.progress.findMany({
    where: { crn: classId, group_id: groupId },
    select: { step: true },
  });
  return leftmostStep(rows.map((row) => row.step ?? 'none'));
}

export function createStepResetRepository(db: PrismaDb): StepResetRepository {
  return {
    preview: async (group, step) => {
      const [counts, current, offer] = await Promise.all([
        Promise.all(
          workFromStepOn(step).map(
            async (work) => [work.label, await work.count(db, group)] as const
          )
        ).then(Object.fromEntries<number>),
        currentStep(db, group),
        db.offers.findFirst({
          where: { group_id: group.groupId, class_id: group.classId },
          select: { status: true },
        }),
      ]);
      return { step, currentStep: current, counts, offerStatus: offer?.status ?? null };
    },

    // Whole, so a deadlock with a student's progress write retries the reset
    // instead of answering 500.
    reset: (group, step) =>
      withUniqueRetry(() =>
        db.$transaction(async (tx): Promise<StepResetResult> => {
          const current = await currentStep(tx, group);
          if (current !== step) return { status: 'not-current', currentStep: current };

          const erased: StepWorkCounts = {};
          for (const work of workFromStepOn(step)) {
            erased[work.label] = (await work.erase(tx, group)).count;
          }

          // A member already past the step comes back to its start with the rest.
          // Completions from the step on go too: they mark the barriers the group
          // now has to pass again.
          await tx.progress.updateMany({
            where: {
              crn: group.classId,
              group_id: group.groupId,
              step: { in: fromStepOn(step).slice(1) },
            },
            data: { step },
          });
          await tx.step_Completion.deleteMany({
            where: { ...inGroup(group), step: { in: fromStepOn(step) } },
          });

          return { status: 'reset', erased };
        })
      ),
  };
}
