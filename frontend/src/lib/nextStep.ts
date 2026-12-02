import { STEP_LABEL, STEP_TO_ROUTE } from '../hooks/useProgress';
import type { Step } from '../types';

// Where the dashboard's one button sends a student. Nothing opens until the
// group has a job, and the employer panel is a stub, so a student past the
// offer goes back to the offer.
export function nextStep(progress: Step, hasJob: boolean): { label: string; route: string } | null {
  if (!hasJob) return null;
  if (progress === 'none') {
    return { label: `Start: ${STEP_LABEL.job_description}`, route: STEP_TO_ROUTE.job_description };
  }
  const step = progress === 'employer' ? 'offer' : progress;
  return { label: `Continue: ${STEP_LABEL[step]}`, route: STEP_TO_ROUTE[step] };
}
