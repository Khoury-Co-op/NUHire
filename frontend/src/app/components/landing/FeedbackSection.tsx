import FaqSection from './FaqSection';
import FeedbackForm from './FeedbackForm';

/** "Got Feedback?": the intro and Quick Answers on the left, the form on the right. */
export default function FeedbackSection() {
  return (
    <section
      id="feedback"
      aria-labelledby="feedback-heading"
      className="flex w-full flex-col xl:flex-row"
    >
      <div className="flex flex-1 flex-col px-6 pb-24 pt-9 lg:px-16">
        <h2
          id="feedback-heading"
          className="text-[56px] font-bold leading-tight text-red-600 sm:text-[96px] sm:leading-[normal]"
        >
          Got Feedback?
        </h2>

        <div className="mt-2 flex w-full max-w-[377px] flex-col gap-1">
          <p className="max-w-[366px] text-base leading-[normal] font-bold text-gray-700">
            Report a problem, request instructor account, or send a question or concern.
          </p>
          <div className="flex items-start gap-[11px]">
            <span aria-hidden="true" className="h-[52px] w-1 shrink-0 rounded-full bg-blue-600" />
            <p className="max-w-[366px] text-base leading-[normal] font-bold text-gray-700">
              <span className="text-red-600">Something broke mid-class?</span> Let your instructor
              know first so the session can keep going, then send us the details here.
            </p>
          </div>
        </div>

        <FaqSection />
      </div>

      <FeedbackForm />
    </section>
  );
}
