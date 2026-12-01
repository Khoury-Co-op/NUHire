'use client';
import { API_BASE_URL } from '../../../lib/api';
import { useState } from 'react';

export type SignInRole = 'student' | 'instructor';

type RoleContent = {
  tabLabel: string;
  title: string;
  description: string;
  /** Line under the divider. Omitted for instructors until the account-request link has a home. */
  footnote?: string;
};

const roleContent: Record<SignInRole, RoleContent> = {
  student: {
    tabLabel: 'Student',
    title: 'Sign in',
    description: 'Use your school account to open your dashboard and classes.',
    footnote: 'Have a class code? Add it from the dashboard after you sign in.',
  },
  instructor: {
    tabLabel: 'Instructor',
    title: 'Manage Your Sessions',
    description: 'Sign in to manage your classes and groups, and start live sessions',
  },
};

const roles: SignInRole[] = ['student', 'instructor'];

export default function SignInCard() {
  const [activeRole, setActiveRole] = useState<SignInRole>('student');
  const content = roleContent[activeRole];

  return (
    // The CTA jumps here. scroll-mt-20 stops 80px short, the same gap the card
    // has below the navbar in the Figma, so it doesn't land flush with the top.
    <div id="sign-in" className="flex w-full max-w-[657px] scroll-mt-20 flex-col lg:h-[500px]">
      <div role="tablist" aria-label="Sign in as" className="flex items-end">
        {roles.map((role) => {
          const isActive = role === activeRole;
          return (
            <button
              key={role}
              type="button"
              role="tab"
              id={`sign-in-tab-${role}`}
              aria-selected={isActive}
              aria-controls="sign-in-panel"
              className={`rounded-t-2xl px-8 text-base leading-[normal] font-bold text-white ${
                isActive ? 'bg-red-600 py-4' : 'bg-red-800 pb-2 pt-4'
              }`}
              onClick={() => setActiveRole(role)}
            >
              {roleContent[role].tabLabel}
            </button>
          );
        })}
      </div>

      {/* The 16px red frame around the white panel is the Figma's border-16. */}
      <div
        role="tabpanel"
        id="sign-in-panel"
        aria-labelledby={`sign-in-tab-${activeRole}`}
        className="flex flex-1 rounded-b-2xl rounded-tr-2xl bg-red-600 p-4"
      >
        <div className="flex flex-1 flex-col justify-center gap-10 rounded-lg bg-white px-5 py-10 sm:px-8">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 text-gray-700">
              <h2 className="text-[32px] leading-[normal] font-bold">{content.title}</h2>
              <p className="text-base leading-[normal]">{content.description}</p>
            </div>
            <a
              href={`${API_BASE_URL}/auth/keycloak`}
              className="flex min-h-[68px] w-full items-center justify-center rounded-lg border-2 border-red-600 bg-red-600 px-6 text-center text-xl font-bold text-white sm:text-2xl"
            >
              Continue with school login
            </a>
          </div>

          {content.footnote && (
            <div className="flex flex-col gap-4 border-t border-gray-400 pt-4">
              <p className="text-base leading-[normal] text-gray-700">{content.footnote}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
