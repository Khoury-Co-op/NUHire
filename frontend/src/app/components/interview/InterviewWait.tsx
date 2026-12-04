import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import Facts from '@/app/components/facts';
import { Spinner } from '@/app/components/spinner';

interface Props {
  released: boolean;
  leaving: boolean;
  count: number;
  total: number;
  onContinue: () => void;
}

// Covers the screen once every call is saved, until the whole group has
// watched the interviews. The professor's Unstick moves the group on from here
// too, through moveGroup.
export default function InterviewWait({ released, leaving, count, total, onContinue }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <Card
        tone="highlighted"
        className="flex w-[28rem] max-w-full flex-col items-center gap-4 p-8 text-center"
      >
        {released ? (
          <>
            <h2 className="text-2xl font-bold text-gray-800">Your group is done</h2>
            <p className="text-base text-gray-600">Everyone has watched the interviews.</p>
            <Button busy={leaving} onClick={onContinue}>
              Continue to the final pick
            </Button>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-gray-800">Waiting for your group</h2>
            <p className="text-base text-gray-600">
              Your calls are saved. The final pick opens once everyone in your group has finished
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
