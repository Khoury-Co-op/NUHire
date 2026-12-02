import SessionSteps from './SessionSteps';
import SignInCard from './SignInCard';

export default function HeroSection() {
  return (
    // Side by side from 1280px; narrower than that, the sign-in card gets too thin.
    <section className="mx-auto flex w-full max-w-[1440px] flex-col items-start gap-16 px-6 pb-32 pt-12 lg:px-16 xl:flex-row xl:gap-24 xl:pb-8 xl:pt-[79px]">
      <div className="flex w-full flex-col gap-16 xl:w-[559px] xl:shrink-0">
        <div className="flex flex-col gap-4">
          <h1 className="text-5xl font-bold text-red-600 lg:text-[64px] lg:leading-[66px]">
            Step into the hiring manager’s chair.
          </h1>
          <p className="max-w-[428px] text-base leading-[normal] text-gray-700">
            NUHire flips the script for students: Read Job descriptions, review resumes, and decide
            who moves forward. Then see how your calls stack up to the rest of your fellow hiring
            managers.
          </p>
        </div>
        <SessionSteps />
      </div>

      <SignInCard />
    </section>
  );
}
