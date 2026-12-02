import { STEP_LABEL, STEP_TO_ROUTE } from '../hooks/useProgress';
import type { Step } from '../types';

// Where the dashboard's one button sends a student. Nothing opens until the
// group has a job.
export function nextStep(progress: Step, hasJob: boolean): { label: string; route: string } | null {
  if (!hasJob) return null;
  if (progress === 'none') {
    return { label: `Start: ${STEP_LABEL.job_description}`, route: STEP_TO_ROUTE.job_description };
  }
  return { label: `Continue: ${STEP_LABEL[progress]}`, route: STEP_TO_ROUTE[progress] };
}
