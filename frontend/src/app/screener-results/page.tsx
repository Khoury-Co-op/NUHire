'use client';
export const dynamic = 'force-dynamic';

import { useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '@/app/components/navbar-admin';
import ScreenerJobPanel from '@/app/components/screenerJobPanel';
import { LoadingCards, Notice } from '@/app/components/screenerStates';
import { useAuth } from '@/app/components/AuthContext';
import { PageLoader } from '@/app/components/spinner';
import { useClassScreening } from '@/hooks/useClassScreening';
import { useModeratorClassList } from '@/hooks/useModeratorClassList';

// The professor's view of the screener: every job being screened in a class,
// how far its screens have got, and each resume's result, the same cards the
// students see. The API answers only a professor who teaches the class.
const ScreenerResults = () => {
  const router = useRouter();
  const { user, loading: userLoading } = useAuth();
  const {
    classes,
    loading: classesLoading,
    error: classesError,
    retry: retryClasses,
  } = useModeratorClassList(user?.email);
  const [selectedClass, setSelectedClass] = useState('');
  const { jobs, loading, error, refetch } = useClassScreening(selectedClass);
  const pickerId = useId();

  useEffect(() => {
    if (classes.length > 0 && !selectedClass) setSelectedClass(classes[0].crn.toString());
  }, [classes, selectedClass]);

  const isAdmin = user?.affiliation === 'admin';
  useEffect(() => {
    if (!userLoading && !isAdmin) router.push('/');
  }, [userLoading, isAdmin, router]);

  if (userLoading || !isAdmin) return <PageLoader />;

  let body: ReactNode;
  if (classesError && classes.length === 0) {
    body = (
      <Notice
        title="Couldn’t load your classes"
        action={{ label: 'Try again', onClick: retryClasses }}
      >
        Check your connection and try again.
      </Notice>
    );
  } else if (classesLoading && classes.length === 0) {
    body = <LoadingCards />;
  } else if (!selectedClass) {
    body = (
      <Notice title="No class yet">
        Screener results belong to a class. Create one, and its jobs show up here.
      </Notice>
    );
  } else if (error === 'forbidden') {
    body = (
      <Notice title="Not your class">
        Only a professor who teaches class {selectedClass} can see its screener results.
      </Notice>
    );
  } else if (error && !jobs) {
    body = (
      <Notice
        title="Couldn’t load the screener results"
        action={{ label: 'Try again', onClick: refetch }}
      >
        Check your connection and try again.
      </Notice>
    );
  } else if (loading || !jobs) {
    body = <LoadingCards />;
  } else if (jobs.length === 0) {
    body = (
      <Notice title="Nothing to screen yet">
        Give a job keywords on the upload page, or assign one to a group, and it shows up here.
      </Notice>
    );
  } else {
    body = (
      <div className="flex flex-col gap-5">
        {jobs.map((job) => (
          <ScreenerJobPanel
            key={job.job_id}
            job={job}
            classId={selectedClass}
            onChanged={refetch}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <NavbarAdmin />
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 sm:px-6 sm:py-9">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[1.75rem] font-bold leading-9 tracking-[-0.01em] text-gray-800 sm:text-[2.5rem] sm:leading-[3rem]">
              Screener results
            </h1>
            <p className="max-w-[70ch] text-[0.9375rem] leading-6 text-gray-600">
              What the screener found for each job in your class. Students see a job’s results from
              the group review on, after their own votes.
            </p>
          </div>
          {classes.length > 0 && (
            <div className="flex flex-col gap-1">
              <label htmlFor={pickerId} className="text-[0.8125rem] font-medium text-gray-700">
                Class
              </label>
              <select
                id={pickerId}
                value={selectedClass}
                onChange={(event) => setSelectedClass(event.target.value)}
                className="min-h-11 rounded-[10px] border border-gray-300 bg-white px-3 text-[0.9375rem] text-gray-900 focus:border-black focus:outline-none focus:ring-2 focus:ring-black"
              >
                {classes.map((each) => (
                  <option key={each.crn} value={each.crn}>
                    CRN {each.crn}
                  </option>
                ))}
              </select>
            </div>
          )}
        </header>
        {body}
      </main>
    </div>
  );
};

export default ScreenerResults;
