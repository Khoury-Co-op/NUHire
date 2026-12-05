import { STEP_ORDER } from '@/hooks/useProgress';
import type { LiveStudent, Step } from '@/types';
import { displayName } from '@/lib/displayName';
import { SESSION_STAGES } from '@/app/components/session/sessionSteps';

// The four steps are the student header's own list, so both screens name them
// the same. Two rules are the Overview's: a student who has not started counts
// on step 1, and 'employer', which the header files under the final pick, is
// past all four here, so the group reads as finished.
export const FINISHED = SESSION_STAGES.length;

/** 0 to 3 for the four steps, 4 once the group is through the final pick. */
export const stageOf = (step: Step | null): number => {
  if (step === 'employer') return FINISHED;
  const index = SESSION_STAGES.findIndex((stage) => stage.steps.includes(step ?? 'none'));
  return index === -1 ? 0 : index;
};

/** How far through the activity a step is, 0 at the start and 1 when finished. */
export const progressOf = (step: Step | null): number =>
  Math.max(0, STEP_ORDER.indexOf(step ?? 'none')) / (STEP_ORDER.length - 1);

// The gates saved server-side. Offer confirmations live only in the browser.
const GATE_FIELD: Partial<Record<Step, 'review_completed_at' | 'confirmed_at'>> = {
  res_1: 'review_completed_at',
  res_2: 'confirmed_at',
};

// Only these pages listen for moveGroup. Anywhere else force-advance writes the
// rows but nobody's screen moves, so unsticking would report a fake success.
export const UNSTICK_STEPS: Step[] = ['res_1', 'res_2', 'interview', 'offer'];

export const nextStepOf = (step: Step | undefined): Step | undefined =>
  step ? (STEP_ORDER[STEP_ORDER.indexOf(step) + 1] as Step | undefined) : undefined;

/** Present members of the group still short of the gate the group is waiting at. */
export const waitingOn = (
  students: LiveStudent[],
  groupId: number,
  step: Step | undefined
): LiveStudent[] => {
  const gateField = step ? GATE_FIELD[step] : undefined;
  return gateField
    ? students.filter(
        (student) =>
          student.group_id === groupId && student.present_at !== null && student[gateField] === null
      )
    : [];
};

export interface GroupSummary {
  groupId: number;
  step: Step;
  members: LiveStudent[];
  present: number;
  waiting: LiveStudent[];
  /** Partly through a gate: some members are done and the rest hold the group back. */
  stuck: boolean;
  next: Step | undefined;
  canUnstick: boolean;
}

export const summarizeGroups = (
  students: LiveStudent[],
  groupSteps: Record<number, Step>
): GroupSummary[] => {
  const groupIds = [...new Set(students.map((student) => student.group_id))].sort((a, b) => a - b);
  return groupIds.map((groupId) => {
    const members = students.filter((student) => student.group_id === groupId);
    const step = groupSteps[groupId] ?? 'none';
    const present = members.filter((member) => member.present_at !== null).length;
    const waiting = waitingOn(students, groupId, step);
    const next = nextStepOf(step);
    return {
      groupId,
      step,
      members,
      present,
      waiting,
      // At the start of a step everyone is waiting, which is not stuck.
      stuck: waiting.length > 0 && waiting.length < present,
      next,
      canUnstick: members[0]?.started === 1 && !!next && UNSTICK_STEPS.includes(step),
    };
  });
};

/** Signed in at some point, but not connected right now. */
export const isDisconnected = (student: LiveStudent): boolean =>
  student.present_at !== null && !student.online;

export type Attention =
  | { kind: 'group'; key: string; title: string; detail: string; group: GroupSummary }
  | { kind: 'student'; key: string; title: string; detail: string };

/**
 * What the professor should look at: stuck groups first, then students who
 * dropped off, then students whose group started without them.
 */
export const needsAttention = (groups: GroupSummary[]): Attention[] => {
  const stuck: Attention[] = groups
    .filter((group) => group.stuck)
    .map((group) => ({
      kind: 'group',
      key: `group-${group.groupId}`,
      title: `Group ${group.groupId}`,
      detail: `Waiting on ${group.waiting.length} of ${group.present}: ${group.waiting
        .map(displayName)
        .join(', ')}`,
      group,
    }));

  const students = groups.flatMap((group) => group.members);
  const disconnected: Attention[] = students.filter(isDisconnected).map((student) => ({
    kind: 'student',
    key: `student-${student.id}`,
    title: `${displayName(student)} · Group ${student.group_id}`,
    detail: 'Disconnected',
  }));
  const missing: Attention[] = students
    .filter((student) => student.started === 1 && student.present_at === null && !student.online)
    .map((student) => ({
      kind: 'student',
      key: `student-${student.id}`,
      title: `${displayName(student)} · Group ${student.group_id}`,
      detail: 'Group started, not signed in',
    }));

  return [...stuck, ...disconnected, ...missing];
};

export type StageStatus = 'done' | 'active' | 'ahead';

export interface ClassStats {
  total: number;
  present: number;
  online: number;
  disconnected: number;
  groups: number;
  finishedGroups: number;
  /** Signed-in students on each of the four steps, by their own progress. */
  perStage: number[];
  /**
   * Active while a signed-in student is on the step, done once all of them
   * are past it, ahead otherwise. From the same counts as perStage, so a
   * step never reads done with someone still on it.
   */
  stageStatus: StageStatus[];
}

export const classStats = (students: LiveStudent[], groups: GroupSummary[]): ClassStats => {
  const reached = students
    .filter((student) => student.present_at !== null)
    .map((student) => stageOf(student.step));
  const perStage = SESSION_STAGES.map((_, stage) => reached.filter((r) => r === stage).length);
  const stageStatus = SESSION_STAGES.map((_, stage): StageStatus => {
    if (perStage[stage] > 0) return 'active';
    if (reached.length > 0 && reached.every((r) => r > stage)) return 'done';
    return 'ahead';
  });
  return {
    total: students.length,
    present: reached.length,
    online: students.filter((student) => student.online).length,
    disconnected: students.filter(isDisconnected).length,
    groups: groups.length,
    finishedGroups: groups.filter((group) => stageOf(group.step) === FINISHED).length,
    perStage,
    stageStatus,
  };
};
