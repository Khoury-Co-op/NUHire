import { describe, expect, it } from 'vitest';
import { STEP_ORDER } from '@/hooks/useProgress';
import { SESSION_STAGES, stageStates, stepForRoute } from './sessionSteps';

describe('SESSION_STAGES', () => {
  it('covers every step after none exactly once, in STEP_ORDER', () => {
    const covered = SESSION_STAGES.flatMap((stage) => stage.steps);
    expect(covered).toEqual(STEP_ORDER.filter((step) => step !== 'none'));
  });
});

describe('stageStates', () => {
  it('marks nothing done before the job description', () => {
    expect(stageStates('none')).toEqual(['upcoming', 'upcoming', 'upcoming', 'upcoming']);
  });

  it('moves from resume review straight to interviews', () => {
    expect(stageStates('res_1')).toEqual(['done', 'current', 'upcoming', 'upcoming']);
    expect(stageStates('interview')).toEqual(['done', 'done', 'current', 'upcoming']);
  });

  it('shows the final pick as current once the offer is out', () => {
    expect(stageStates('employer')).toEqual(['done', 'done', 'done', 'current']);
  });
});

describe('stepForRoute', () => {
  it('reads the step a page renders', () => {
    expect(stepForRoute('/interview-stage')).toBe('interview');
  });

  it('returns undefined for a page that is not a step', () => {
    expect(stepForRoute('/notes')).toBeUndefined();
  });
});
