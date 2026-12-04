import { STEP_ORDER } from '../config/steps';

/**
 * The steps that leave work behind, and so the ones a professor can reset. The
 * job description and the employer panel write nothing to erase.
 */
export const RESETTABLE_STEPS = [
  'res_1',
  'res_2',
  'interview',
  'offer',
] as const satisfies readonly (typeof STEP_ORDER)[number][];
export type ResettableStep = (typeof RESETTABLE_STEPS)[number];

export function isResettableStep(value: unknown): value is ResettableStep {
  return RESETTABLE_STEPS.some((step) => step === value);
}

/** How many rows of each kind a step reset erases, keyed by a label the professor reads. */
export type StepWorkCounts = Record<string, number>;

/** What resetting a group's step would erase, shown to the professor before they confirm. */
export interface StepResetPreview {
  step: ResettableStep;
  /** The group's step now. Only this step can be reset. */
  currentStep: string;
  counts: StepWorkCounts;
  offerStatus: 'pending' | 'accepted' | 'rejected' | null;
}

/** The `stepReset` socket event: the professor erased the group's work on `step`. */
export interface StepResetEvent {
  step: ResettableStep;
  targetPage: string;
}
