import FaqSection from './FaqSection';

/**
 * "Got Feedback?": the intro and Quick Answers. The Figma puts a 528px feedback
 * form beside them; it stays out until we decide where submissions go
 * (OAS-355), so the column keeps the 912px it had next to the form.
 */
export default function FeedbackSection() {
  return (
    <section id="feedback" aria-labelledby="feedback-heading" className="flex w-full flex-col">
      <div className="flex w-full max-w-[912px] flex-col px-6 pb-24 pt-9 lg:px-16">
        <h2
          id="feedback-heading"
          className="text-[56px] font-bold leading-tight text-red-600 sm:text-[96px] sm:leading-[normal]"
        >
          Got Feedback?
        </h2>

        <div className="mt-2 flex w-full max-w-[377px] flex-col gap-1">
          <div className="flex items-start gap-[11px]">
            <span aria-hidden="true" className="h-[52px] w-1 shrink-0 rounded-full bg-blue-600" />
            <p className="max-w-[366px] text-base leading-[normal] font-bold text-gray-700">
              <span className="text-red-600">Something broke mid-class?</span> Let your instructor
              know first so the session can keep going.
            </p>
          </div>
        </div>

        <FaqSection />
      </div>
    </section>
  );
}
