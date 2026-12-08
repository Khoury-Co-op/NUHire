'use client';
export const dynamic = 'force-dynamic';
import { API_BASE_URL } from '@/lib/api';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Popup from '@/app/components/popup';
import Chip from '@/app/components/chip';
import { fetchProgress, useProgressManager } from '@/app/components/progress';
import { STEP_LABEL } from '@/hooks/useProgress';
import { useAuth } from '@/app/components/AuthContext';
import { JoinClassCard } from '@/app/components/JoinClassCard';
import { useSocket } from '@/app/components/socketContext';
import { PageLoader } from '@/app/components/spinner';
import { useCatchUp } from '@/hooks/useCatchUp';
import { useJobDescription } from '@/hooks/useJobDescription';
import { nextStep } from '@/lib/nextStep';
import type { Step } from '@/types';

const PRIMARY_BUTTON =
  'inline-flex rounded-[10px] bg-neu-red px-7 py-3.5 text-[15px] font-bold leading-6 text-white hover:bg-red-700';
const DISABLED_BUTTON =
  'inline-flex rounded-[10px] bg-gray-100 px-7 py-3.5 text-[15px] font-bold leading-6 text-gray-400 cursor-not-allowed';

const Dashboard = () => {
  const { updateProgress } = useProgressManager();
  const socket = useSocket();

  const [popup, setPopup] = useState<{ headline: string; message: string } | null>(null);
  const [progress, setProgress] = useState<Step>('none');
  const { user, loading: userloading, refetchUser } = useAuth();
  const catchUp = useCatchUp(!!user);
  const {
    job,
    loading: jobLoading,
    error: jobError,
    refetch: refetchJob,
  } = useJobDescription(user, {
    includeFile: false,
    refetchOnJobUpdated: true,
  });

  const syncProgress = useCallback(async () => {
    if (!user) return;
    const currentProgress = await fetchProgress(user);
    setProgress(currentProgress);
    localStorage.setItem('progress', currentProgress);
  }, [user]);

  useEffect(() => {
    syncProgress();
  }, [syncProgress]);

  useEffect(() => {
    if (!socket || !user) return;

    const roomId = `group_${user.group_id}_class_${user.class}`;
    socket.emit('joinGroup', roomId);

    const handleReconnect = async () => {
      socket.emit('joinGroup', roomId);
      // A jobUpdated sent while this socket was down went to a room it was not
      // in. Re-read the job and progress so the dashboard is not left stale.
      await refetchJob();
      await syncProgress();
    };

    socket.on('connect', handleReconnect);

    return () => {
      socket.off('connect', handleReconnect);
    };
  }, [refetchJob, socket, syncProgress, user]);

  const hasUpdatedPageRef = useRef(false);

  useEffect(() => {
    if (!socket || !user?.email) return;

    socket.emit('studentOnline', { studentId: user.email });

    if (hasUpdatedPageRef.current) return;

    const updateCurrentPage = async () => {
      try {
        await fetch(`${API_BASE_URL}/users/update-currentpage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ page: 'dashboard', user_email: user.email }),
          credentials: 'include',
        });
        hasUpdatedPageRef.current = true;
      } catch (error) {
        console.error('Error updating current page:', error);
      }
    };

    updateCurrentPage();
  }, [socket, user?.email]);

  useEffect(() => {
    if (!socket || !user) return;

    const handleJobUpdated = async ({ job, reset }: { job: string; reset?: boolean }) => {
      setPopup({
        headline: 'You have been assigned a new job!',
        message: `You are an employer for ${job}!`,
      });

      // Only a reset erases the group's work. A job change with reset: false
      // must keep the student's comments and progress. A missing flag is an
      // older payload, which always meant a reset.
      if (reset !== false) {
        localStorage.removeItem('pdf-comments');
        await updateProgress(user, 'job_description');
        setProgress('job_description');
        localStorage.setItem('progress', 'job_description');
      }

      // useJobDescription refetches the new job itself.
      await syncProgress();
    };

    const handleReceivePopup = ({ headline, message }: { headline: string; message: string }) => {
      setPopup({ headline, message });
    };

    socket.on('jobUpdated', handleJobUpdated);
    socket.on('receivePopup', handleReceivePopup);

    return () => {
      socket.off('jobUpdated', handleJobUpdated);
      socket.off('receivePopup', handleReceivePopup);
    };
  }, [socket, user, updateProgress, syncProgress]);

  if (userloading) {
    return <PageLoader />;
  }

  if (!user || user.affiliation !== 'student') return null;

  const next = nextStep(progress, !!job);
  const jobFailed = !job && (jobError === 'assignment' || jobError === 'network');

  return (
    <div className="flex-1 bg-gray-50">
      <main className="mx-auto max-w-[1168px] px-6 pb-16 pt-12">
        <h1 className="text-[40px] font-bold leading-[48px] text-gray-900">Hi, {user.f_name}!</h1>
        <p className="mt-2 text-gray-500">Your class and session status.</p>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,736px)_360px]">
          <section
            aria-label="My class"
            className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm"
          >
            <div className="flex items-center justify-between">
              {progress === 'none' ? (
                <Chip kind="neutral">Not started</Chip>
              ) : progress === 'employer' ? (
                <Chip kind="neutral">Finished</Chip>
              ) : (
                <Chip kind="success">In progress</Chip>
              )}
              <span className="text-xs text-gray-500">My class</span>
            </div>
            <h2 className="mt-4 text-[28px] font-bold leading-9 text-gray-900">
              Class {user.class}
            </h2>
            <p className="mt-1 text-gray-500">
              {user.group_id ? `Group ${user.group_id}` : 'Not in a group yet'}
            </p>

            <div className="my-6 border-t border-gray-200" />

            {jobFailed ? (
              <>
                <p className="text-gray-900">Your group&apos;s job could not be loaded.</p>
                <button type="button" onClick={refetchJob} className={`${PRIMARY_BUTTON} mt-6`}>
                  Retry
                </button>
              </>
            ) : (
              <>
                <p className="text-gray-900">
                  {job
                    ? `Your group is hiring for ${job.title}.`
                    : !user.group_id
                      ? "Your professor hasn't put you in a group yet. You'll see it here as soon as they do."
                      : jobLoading
                        ? "Checking your group's job…"
                        : "Your professor hasn't assigned your group a job yet. You'll see it here as soon as they do."}
                </p>
                <div className="mt-6">
                  {next ? (
                    <Link href={next.route} className={PRIMARY_BUTTON}>
                      {next.label}
                    </Link>
                  ) : (
                    <span aria-disabled="true" className={DISABLED_BUTTON}>
                      Start: {STEP_LABEL.job_description}
                    </span>
                  )}
                </div>
              </>
            )}
          </section>
          <JoinClassCard onJoined={refetchUser} />
        </div>
      </main>

      {popup && (
        <Popup headline={popup.headline} message={popup.message} onDismiss={() => setPopup(null)} />
      )}
      {catchUp.step && (
        <Popup
          headline="Your group is ahead of you"
          // Offered to anyone behind, not only late arrivals, so it names no
          // step as skipped: someone who already did their review keeps it.
          message={`Your group is on ${STEP_LABEL[catchUp.step]}. Join them there? Any steps before it that you have not done will be skipped.`}
          confirmLabel="Join my group"
          busy={catchUp.joining}
          onDismiss={catchUp.dismiss}
          onConfirm={() =>
            catchUp
              .join()
              .catch((error: Error) =>
                setPopup({ headline: 'Could not join your group', message: error.message })
              )
          }
        />
      )}
    </div>
  );
};

export default Dashboard;
