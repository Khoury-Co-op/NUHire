import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import { Checkbox } from '@/app/components/checkbox';
import { VERDICT_LABEL, VERDICTS, type Draft } from '@/lib/interviewRating';

interface Props {
  draft: Draft;
  qualifications: string[];
  onChange: (draft: Draft) => void;
  onSave: () => void;
  saving: boolean;
  disabled: boolean;
  // The last candidate left to watch saves and finishes rather than moving on.
  last: boolean;
}

// The "How did they do?" card: a Strong / Mixed / Weak call, the job's
// qualifications the student heard, and Save & next.
export default function VerdictCard({
  draft,
  qualifications,
  onChange,
  onSave,
  saving,
  disabled,
  last,
}: Props) {
  const toggle = (qualification: string, on: boolean) =>
    onChange({
      ...draft,
      heard: on ? [...draft.heard, qualification] : draft.heard.filter((q) => q !== qualification),
    });

  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-[17px] font-bold leading-6 text-gray-800">How did they do?</h2>
      <div role="radiogroup" aria-label="How did they do?" className="flex gap-2">
        {VERDICTS.map((verdict) => {
          const selected = draft.verdict === verdict;
          return (
            <Button
              key={verdict}
              role="radio"
              aria-checked={selected}
              size="sm"
              variant={selected ? 'neutralActive' : 'neutral'}
              disabled={disabled}
              onClick={() => onChange({ ...draft, verdict })}
            >
              {VERDICT_LABEL[verdict]}
            </Button>
          );
        })}
      </div>
      {qualifications.length > 0 && (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 text-[13px] leading-5 text-gray-500">
            Qualifications you heard
          </legend>
          {qualifications.map((qualification) => (
            <Checkbox
              key={qualification}
              label={qualification}
              checked={draft.heard.includes(qualification)}
              disabled={disabled}
              onChange={(on) => toggle(qualification, on)}
            />
          ))}
        </fieldset>
      )}
      <Button
        className="w-full"
        busy={saving}
        disabled={disabled || !draft.verdict}
        onClick={onSave}
      >
        {saving ? 'Saving…' : last ? 'Save & finish' : 'Save & next candidate'}
      </Button>
    </Card>
  );
}
