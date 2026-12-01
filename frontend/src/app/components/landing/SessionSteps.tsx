import CircleGlyph from './CircleGlyph';

// Content lives in data, not markup: adding or rewording a step is a one-line
// change and the list can't drift out of numbering order.
const steps = [
  {
    title: 'Join your class.',
    body: 'Enter the class code from your instructor on your dashboard.',
  },
  {
    title: 'Wait for your instructor.',
    body: 'Your group waits together until your instructor starts the session.',
  },
  {
    title: 'Review and vote.',
    body: 'Work through four steps, then vote as a group on a final pick.',
  },
];

export default function SessionSteps() {
  return (
    <section aria-labelledby="session-steps-heading" className="flex w-full flex-col">
      <h2
        id="session-steps-heading"
        className="text-[32px] leading-[normal] font-bold text-gray-900"
      >
        How a class session works
      </h2>
      <ol className="flex flex-col gap-1">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="flex w-full max-w-[486px] items-start gap-2.5 rounded-lg bg-white py-2 pr-2"
          >
            <CircleGlyph>{index + 1}</CircleGlyph>
            <p className="w-full max-w-[428px] text-base leading-[normal]">
              <span className="font-bold text-black">{step.title}</span>{' '}
              <span className="text-gray-700">{step.body}</span>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
