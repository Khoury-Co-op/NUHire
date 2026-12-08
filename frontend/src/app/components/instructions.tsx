import { FC } from 'react';
import { Button } from '@/app/components/button';
import { Card } from '@/app/components/card';

interface InstructionsProps {
  instructions: string[];
  onDismiss: () => void;
  title?: string;
  buttonText?: string;
}

// A step's how-to, shown over the page when the step opens. The session header
// above every step already shows where the student is in the four steps, so
// this no longer draws its own progress bar.
const Instructions: FC<InstructionsProps> = ({
  instructions,
  onDismiss,
  title = 'Instructions',
  buttonText = 'Dismiss & Start',
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
    <Card
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="flex w-[34rem] max-w-full flex-col gap-5 p-8"
    >
      <h2 className="text-2xl font-bold leading-8 text-gray-800">{title}</h2>
      <ul className="flex list-disc flex-col gap-3 pl-5 text-base leading-6 text-gray-700">
        {instructions.map((instruction, index) => (
          <li key={index}>{instruction}</li>
        ))}
      </ul>
      <Button className="w-full" onClick={onDismiss}>
        {buttonText}
      </Button>
    </Card>
  </div>
);

export default Instructions;
