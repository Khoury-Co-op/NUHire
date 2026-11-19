import Image from 'next/image';

// The Figma's four request types. Bug Report is the variant the design shows,
// so it is the one this form's fields follow.
const categories = ['Bug Report', 'General Feedback', 'Instructor Account Request', 'Question'];

// Draft list: the main screens a student or instructor can be on. Edit freely.
const locations = [
  'Main sign-in page / this page',
  'Dashboard',
  'Job description',
  'Resume review',
  'Group resume review',
  'Interviews',
  'Make an offer',
  'Instructor dashboard',
  'Somewhere else',
];

const fieldClass =
  'w-full rounded-lg border border-black bg-white p-2.5 text-base leading-[normal] font-medium text-gray-900 placeholder:text-gray-500 drop-shadow-[0_4px_2px_rgba(0,0,0,0.25)]';
const labelClass = 'text-base leading-[normal] font-bold text-white';

function Optional() {
  return <span className="font-bold text-gray-300"> (optional)</span>;
}

/**
 * The Figma "Form" panel, Bug Report variant. Static for now: the fields are
 * real form controls (so typing, picking a type and choosing a file already
 * work), but nothing is sent. The send button is type="button" and there is
 * no submit button, so pressing Enter can't submit the form and put what was
 * typed into the URL.
 */
export default function FeedbackForm() {
  return (
    <form
      aria-labelledby="feedback-form-heading"
      // Stacked under the FAQ (below 1280px), the panel spans the screen, so its
      // padding matches the left column's and its contents stop at 640px.
      className="flex w-full flex-col gap-4 bg-blue-900 px-6 py-12 sm:px-8 lg:px-16 xl:min-h-[1072px] xl:w-[528px] xl:shrink-0 xl:p-8 [&>*]:w-full [&>*]:max-w-[640px] xl:[&>*]:max-w-none"
    >
      {/* A legend isn't laid out as a flex child, so its spacing is a margin. */}
      <fieldset>
        <legend
          id="feedback-form-heading"
          className="mb-8 text-[32px] leading-[normal] font-bold text-white"
        >
          What’s this about?
        </legend>
        {/* Radio inputs styled as pills: only one can be picked, and the
            selection works without any JavaScript. */}
        <div className="flex flex-wrap gap-2">
          {categories.map((category, index) => (
            <label key={category} className="cursor-pointer">
              <input
                type="radio"
                name="category"
                value={category}
                defaultChecked={index === 0}
                className="peer sr-only"
              />
              <span className="flex h-10 items-center rounded-full border-2 border-gray-700 bg-blue-600 px-4 text-base leading-[normal] font-medium text-white drop-shadow-[0_4px_2px_rgba(0,0,0,0.25)] peer-checked:border-red-600 peer-checked:bg-red-600 peer-focus-visible:ring-2 peer-focus-visible:ring-white">
                {category}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-[21px]">
        <div className="grid grid-cols-1 gap-[21px] sm:grid-cols-[197fr_250fr]">
          <div className="flex flex-col gap-1">
            <label htmlFor="feedback-name" className={labelClass}>
              Name
            </label>
            <input
              id="feedback-name"
              name="name"
              type="text"
              autoComplete="name"
              className={fieldClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="feedback-email" className={labelClass}>
              Email
            </label>
            <input
              id="feedback-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@northeastern.edu"
              className={fieldClass}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="feedback-location" className={labelClass}>
            Where did this happen?
          </label>
          <div className="relative">
            <select
              id="feedback-location"
              name="location"
              defaultValue={locations[0]}
              className={`${fieldClass} cursor-pointer appearance-none pr-10`}
            >
              {locations.map((location) => (
                <option key={location}>{location}</option>
              ))}
            </select>
            <Image
              src="/landing/chevron-down.svg"
              alt=""
              width={20}
              height={20}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="feedback-details" className={labelClass}>
            What happened?
          </label>
          <textarea
            id="feedback-details"
            name="details"
            className={`${fieldClass} h-[130px] resize-y`}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="feedback-steps" className={labelClass}>
            Steps to reproduce bug
            <Optional />
          </label>
          <textarea
            id="feedback-steps"
            name="steps"
            placeholder="1. Open session 2. Clicked..."
            className={`${fieldClass} h-[100px] resize-y`}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="feedback-screenshot" className={labelClass}>
            Screenshot
            <Optional />
          </label>
          <div className="rounded-lg bg-white p-2.5 drop-shadow-[0_4px_2px_rgba(0,0,0,0.25)]">
            <input
              id="feedback-screenshot"
              name="screenshot"
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              className="w-full cursor-pointer text-base leading-[normal] font-medium text-gray-700 file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-red-600 file:p-2.5 file:text-base file:font-medium file:text-white"
            />
          </div>
        </div>
      </div>

      <button
        type="button"
        className="w-full rounded-lg bg-red-600 p-2.5 text-2xl leading-[normal] font-bold text-white"
      >
        Send bug report
      </button>
    </form>
  );
}
