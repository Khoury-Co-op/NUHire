import type { Step } from '../../../types';
import { SESSION_STAGES, stageStates, type StageState } from './sessionSteps';

const DOT: Record<StageState, string> = {
  done: 'bg-neu-red text-white',
  current: 'bg-red-50 border-[1.5px] border-neu-red text-red-700',
  upcoming: 'bg-gray-100 text-gray-500',
};

const LABEL: Record<StageState, string> = {
  done: 'text-gray-600',
  current: 'font-bold text-gray-900',
  upcoming: 'text-gray-500',
};

export default function SessionStepper({ step }: { step: Step }) {
  const states = stageStates(step);
  return (
    <ol aria-label="Activity steps" className="flex shrink-0 items-center gap-2.5">
      {SESSION_STAGES.map((stage, i) => (
        <li key={stage.label} className="flex items-center gap-2.5">
          {i > 0 && (
            <span
              aria-hidden
              className={`h-0.5 w-6 ${states[i - 1] === 'done' ? 'bg-neu-red' : 'bg-gray-200'}`}
            />
          )}
          <span
            aria-current={states[i] === 'current' ? 'step' : undefined}
            className="flex items-center gap-2"
          >
            <span
              className={`flex size-6 items-center justify-center rounded-full text-xs leading-4 tracking-[0.24px] ${DOT[states[i]]}`}
            >
              {i + 1}
            </span>
            <span className={`whitespace-nowrap text-[13px] leading-5 ${LABEL[states[i]]}`}>
              {stage.label}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
