'use client';

import { useId, useState } from 'react';
import Image from 'next/image';

type FaqItemProps = {
  question: string;
  answer: string;
};

/**
 * One row of "Quick Answers": the Figma "Dropdown QnA" component.
 *
 * Each item keeps its own open/closed state because nothing else on the page
 * needs to know it. If the design changes to "only one open at a time", lift
 * this state into FaqSection and pass isOpen/onToggle down instead.
 */
export default function FaqItem({ question, answer }: FaqItemProps) {
  const [isOpen, setIsOpen] = useState(false);
  const answerId = useId();

  return (
    <div className="w-full rounded-lg border border-black bg-white px-2.5 py-8 drop-shadow-[0_4px_2px_rgba(0,0,0,0.25)]">
      <h3>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={answerId}
          onClick={() => setIsOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-4 text-left text-base leading-[normal] font-medium text-red-600"
        >
          {question}
          <Image
            src="/landing/chevron-down.svg"
            alt=""
            width={20}
            height={20}
            className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </h3>
      <p
        id={answerId}
        hidden={!isOpen}
        className="mt-4 text-base leading-[normal] font-medium text-gray-700"
      >
        {answer}
      </p>
    </div>
  );
}
