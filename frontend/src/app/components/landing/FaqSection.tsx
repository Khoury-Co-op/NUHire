import FaqItem from './FaqItem';
import faqData from './faq.json';

type FaqEntry = { question: string; answer: string };

// Questions and answers live in faq.json so copy changes never touch
// component code. The annotation makes TypeScript check the JSON's shape at
// build time: a missing "answer" or a typo'd key fails the typecheck.
const faqs: FaqEntry[] = faqData;

/** "Quick Answers", shown under the Got Feedback intro. */
export default function FaqSection() {
  return (
    <section aria-labelledby="faq-heading" className="mt-[34px] flex w-full flex-col gap-[7px]">
      <h3 id="faq-heading" className="text-[32px] leading-[normal] font-bold text-gray-900">
        Quick Answers
      </h3>
      {/* The negative margin equals the padding, so the gray card bleeds into
          the column margin while the dropdowns line up with the headings and
          stretch to the column's right margin. */}
      <div className="-mx-4 flex flex-col gap-[26px] rounded-2xl bg-gray-50 p-4 drop-shadow-[0_6px_9px_rgba(20,22,27,0.06)] sm:-mx-8 sm:p-8">
        {faqs.map((faq) => (
          <FaqItem key={faq.question} question={faq.question} answer={faq.answer} />
        ))}
      </div>
    </section>
  );
}
