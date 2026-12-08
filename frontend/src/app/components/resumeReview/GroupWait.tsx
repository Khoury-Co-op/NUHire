import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import Facts from '@/app/components/facts';
import { Spinner } from '@/app/components/spinner';

interface Props {
  released: boolean;
  leaving: boolean;
  onContinue: () => void;
  // The defaults are the resume step's; the interview step names its own.
  doneMessage?: string;
  continueLabel?: string;
  nextStep?: string;
  // How many of the group have finished, shown when the step counts them.
  count?: number;
  total?: number;
}

// Covers the screen once every call is saved, until the whole group has
// finished. The professor's Unstick moves the group on from here too.
export default function GroupWait({
  released,
  leaving,
  onContinue,
  doneMessage = 'Everyone has made their calls.',
  continueLabel = 'Continue to interviews',
  nextStep = 'The next step',
  count = 0,
  total = 0,
}: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <Card
        tone="highlighted"
        className="flex w-[28rem] max-w-full flex-col items-center gap-4 p-8 text-center"
      >
        {released ? (
          <>
            <h2 className="text-2xl font-bold text-gray-800">Your group is done</h2>
            <p className="text-base text-gray-600">{doneMessage}</p>
            <Button busy={leaving} onClick={onContinue}>
              {continueLabel}
            </Button>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-gray-800">Waiting for your group</h2>
            <p className="text-base text-gray-600">
              Your calls are saved. {nextStep} opens once everyone in your group has finished
              {total > 0 ? ` (${count} of ${total} done).` : '.'}
            </p>
            <Spinner label="Waiting for your group" />
            <Facts />
          </>
        )}
      </Card>
    </div>
  );
}
