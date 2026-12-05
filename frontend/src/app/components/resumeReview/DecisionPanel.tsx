import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import type { Decision } from '@/lib/resumeReview';

interface Props {
  saving: Decision | null;
  disabled: boolean;
  onDecide: (vote: Decision) => void;
  onPrev?: () => void;
  onNext?: () => void;
}

// Prev and Next are left out at either end of the list by passing no handler.
export default function DecisionPanel({ saving, disabled, onDecide, onPrev, onNext }: Props) {
  const locked = disabled || saving !== null;
  return (
    <>
      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-base font-bold leading-6 text-gray-800">Your call</h2>
        <Button
          className="w-full"
          busy={saving === 'yes'}
          disabled={disabled || saving === 'no'}
          onClick={() => onDecide('yes')}
        >
          {saving === 'yes' ? 'Saving…' : 'Advance'}
        </Button>
        <Button
          variant="brandOutline"
          className="w-full"
          busy={saving === 'no'}
          disabled={disabled || saving === 'yes'}
          onClick={() => onDecide('no')}
        >
          {saving === 'no' ? 'Saving…' : 'Reject'}
        </Button>
        <p className="text-xs font-medium leading-4 tracking-[0.02em] text-gray-500">
          Shortcuts: A advance · R reject
        </p>
      </Card>
      <div className="flex gap-2.5">
        <Button
          variant="secondary"
          className="flex-1"
          disabled={locked || !onPrev}
          onClick={onPrev}
        >
          ‹ Prev
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          disabled={locked || !onNext}
          onClick={onNext}
        >
          Next ›
        </Button>
      </div>
    </>
  );
}
