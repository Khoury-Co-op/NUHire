import type { Step } from '../../../types';
import { STEP_ORDER, STEP_TO_ROUTE } from '../../../hooks/useProgress';

// The four steps a student sees. Progress.step still has seven values, so each
// stage lists the ones it covers: res_2 is the group shortlist, which is part of
// resume review until it is removed, and employer is what follows the final pick.
export const SESSION_STAGES: { label: string; steps: Step[] }[] = [
  { label: 'Job description', steps: ['job_description'] },
  { label: 'Resume review', steps: ['res_1', 'res_2'] },
  { label: 'Interviews', steps: ['interview'] },
  { label: 'Final pick', steps: ['offer', 'employer'] },
];

export type StageState = 'done' | 'current' | 'upcoming';

export function stageStates(step: Step): StageState[] {
  const current = SESSION_STAGES.findIndex((stage) => stage.steps.includes(step));
  return SESSION_STAGES.map((_, i) =>
    i < current ? 'done' : i === current ? 'current' : 'upcoming'
  );
}

/** The step a route renders, read from STEP_TO_ROUTE rather than kept as a second table. */
export const stepForRoute = (pathname: string): Step | undefined =>
  STEP_ORDER.find((step) => STEP_TO_ROUTE[step] === pathname);
