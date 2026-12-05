import { Card } from '@/app/components/card';
import { resumeName } from '@/lib/displayName';
import { STATUS_LABEL, resumeStatus, type Decisions, type ResumeStatus } from '@/lib/resumeReview';
import type { ResumePdfWithCandidate } from '@/types';

const IDLE_ROW = 'border-transparent hover:bg-gray-50';

const STYLE: Record<ResumeStatus, { row: string; avatar: string; label: string }> = {
  current: {
    row: 'border-red-100 bg-red-50',
    avatar: 'bg-neu-red text-white',
    label: 'text-red-700',
  },
  advanced: { row: IDLE_ROW, avatar: 'bg-red-100 text-red-700', label: 'text-success-700' },
  rejected: { row: IDLE_ROW, avatar: 'bg-gray-100 text-gray-500', label: 'text-gray-500' },
  unreviewed: { row: IDLE_ROW, avatar: 'bg-gray-100 text-gray-500', label: 'text-gray-500' },
};

interface Props {
  resumes: ResumePdfWithCandidate[];
  decisions: Decisions;
  currentIndex: number | null;
  onSelect: (index: number) => void;
  disabled: boolean;
}

export default function ResumeList({
  resumes,
  decisions,
  currentIndex,
  onSelect,
  disabled,
}: Props) {
  return (
    <Card className="flex w-[200px] shrink-0 flex-col gap-1.5 overflow-y-auto p-3">
      <h2 className="text-base font-bold leading-6 text-gray-800">Resumes</h2>
      <ul className="flex flex-col gap-1.5">
        {resumes.map((resume, index) => {
          const name = resumeName(resume);
          const status = resumeStatus(decisions[resume.id], index === currentIndex);
          const style = STYLE[status];
          return (
            <li key={resume.id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                disabled={disabled}
                aria-current={status === 'current' ? 'true' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-[10px] border p-2 text-left disabled:cursor-wait ${style.row}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold leading-5 ${style.avatar}`}
                >
                  {name.charAt(0).toUpperCase()}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[13px] font-bold leading-5 text-gray-800">
                    {name}
                  </span>
                  <span
                    className={`text-xs font-medium leading-4 tracking-[0.02em] ${style.label}`}
                  >
                    {STATUS_LABEL[status]}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
