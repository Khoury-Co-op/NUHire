import { describe, expect, it } from 'vitest';
import { STEP_LABEL, STEP_ORDER, STEP_TO_ROUTE } from '../hooks/useProgress';
import { nextStep } from './nextStep';

// The dashboard's one way into the activity. A wrong route here strands a
// student on the dashboard mid-class, or drops them on a step they cannot use.

describe('nextStep', () => {
  it.each(['none', 'res_1'] as const)('offers nothing before a job is assigned (%s)', (step) => {
    expect(nextStep(step, false)).toBeNull();
  });

  it('starts a new student on the job description, not the dashboard', () => {
    expect(nextStep('none', true)).toEqual({
      label: 'Start: Job Description',
      route: '/jobdes',
    });
  });

  it('continues a student on the step they reached', () => {
    expect(nextStep('res_2', true)?.route).toBe('/res-review-group');
  });

  it('sends a student past the offer back to the offer, not the stub', () => {
    expect(nextStep('employer', true)?.route).toBe('/makeOffer');
  });

  it.each(STEP_ORDER.filter((s) => s !== 'none' && s !== 'employer'))(
    "continues at %s with that step's label and route",
    (step) => {
      expect(nextStep(step, true)).toEqual({
        label: `Continue: ${STEP_LABEL[step]}`,
        route: STEP_TO_ROUTE[step],
      });
    }
  );
});
