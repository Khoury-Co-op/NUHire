import {
  candidateStatus,
  STATUS_LABEL,
  type CandidateStatus,
  type Calls,
} from '@/lib/interviewRating';
import type { InterviewCandidate } from '@/types';

const STYLE: Record<CandidateStatus, { card: string; avatar: string; label: string }> = {
  current: {
    card: 'border-2 border-neu-red',
    avatar: 'bg-neu-red text-white',
    label: 'text-red-700',
  },
  watched: {
    card: 'border border-gray-200 hover:bg-gray-50',
    avatar: 'bg-success-50 text-success-700',
    label: 'text-success-700',
  },
  unwatched: {
    card: 'border border-gray-200 hover:bg-gray-50',
    avatar: 'bg-gray-100 text-gray-500',
    label: 'text-gray-500',
  },
};

interface Props {
  candidates: InterviewCandidate[];
  calls: Calls;
  currentIndex: number;
  onSelect: (index: number) => void;
  disabled: boolean;
}

// The "Advanced candidates" column: one card per candidate the group advanced.
export default function CandidateList({
  candidates,
  calls,
  currentIndex,
  onSelect,
  disabled,
}: Props) {
  return (
    <section aria-label="Advanced candidates" className="flex w-[240px] shrink-0 flex-col gap-3">
      <h2 className="text-base font-bold leading-6 text-gray-800">Advanced candidates</h2>
      <ul className="flex flex-col gap-3">
        {candidates.map((candidate, index) => {
          const status = candidateStatus(!!calls[candidate.resume_id], index === currentIndex);
          const style = STYLE[status];
          return (
            <li key={candidate.resume_id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                disabled={disabled}
                aria-current={status === 'current' ? 'true' : undefined}
                className={`flex w-full items-center gap-3 rounded-[10px] bg-white p-3 text-left shadow-card disabled:cursor-wait ${style.card}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold leading-6 ${style.avatar}`}
                >
                  {candidate.name.charAt(0).toUpperCase()}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[15px] font-bold leading-6 text-gray-800">
                    {candidate.name}
                  </span>
                  <span className={`text-[13px] leading-5 ${style.label}`}>
                    {STATUS_LABEL[status]}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
