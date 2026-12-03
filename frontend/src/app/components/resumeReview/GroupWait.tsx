import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';
import Facts from '@/app/components/facts';
import { Spinner } from '@/app/components/spinner';

interface Props {
  released: boolean;
  leaving: boolean;
  onContinue: () => void;
}

// Covers the screen once every call is saved, until the whole group has finished.
export default function GroupWait({ released, leaving, onContinue }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <Card
        tone="highlighted"
        className="flex w-[28rem] max-w-full flex-col items-center gap-4 p-8 text-center"
      >
        {released ? (
          <>
            <h2 className="text-2xl font-bold text-gray-800">Your group is done</h2>
            <p className="text-base text-gray-600">Everyone has made their calls.</p>
            <Button busy={leaving} onClick={onContinue}>
              Continue to the group shortlist
            </Button>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-gray-800">Waiting for your group</h2>
            <p className="text-base text-gray-600">
              Your calls are saved. The next step opens once everyone in your group has finished.
            </p>
            <Spinner label="Waiting for your group" />
            <Facts />
          </>
        )}
      </Card>
    </div>
  );
}
