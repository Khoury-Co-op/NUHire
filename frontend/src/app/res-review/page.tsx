'use client';
export const dynamic = 'force-dynamic';

import { useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { resumeName } from '@/lib/displayName';
import { nextUndecided, shortcutFor, type Decision, type Decisions } from '@/lib/resumeReview';
import { STEP_TO_ROUTE, useProgress } from '@/hooks/useProgress';
import { useCurrentPage } from '@/hooks/useCurrentPage';
import { useResumeDecisions } from '@/hooks/useResumeDecisions';
import { useResReviewBarrier } from '@/hooks/useResReviewBarrier';
import { useShowInstructionsListener } from '@/hooks/useShowInstructionsListener';
import { useAuth } from '@/app/components/AuthContext';
import { useSocket } from '@/app/components/socketContext';
import { useProgressManager } from '@/app/components/progress';
import { useResumes } from '@/app/components/useResumes';
import { SESSION_STAGES } from '@/app/components/session/sessionSteps';
import Popup from '@/app/components/popup';
import Instructions from '@/app/components/instructions';
import Chip from '@/app/components/chip';
import { Card } from '@/app/components/card';
import PanelMessage from '@/app/components/PanelMessage';
import PdfPreview from '@/app/components/PdfPreview';
import { PageLoader, Spinner } from '@/app/components/spinner';
import ResumeList from '@/app/components/resumeReview/ResumeList';
import DecisionPanel from '@/app/components/resumeReview/DecisionPanel';
import QualificationsCard from '@/app/components/resumeReview/QualificationsCard';
import GroupWait from '@/app/components/resumeReview/GroupWait';
import type { Step } from '@/types';

const INSTRUCTIONS = [
  'Read each resume and decide whether to advance or reject the candidate.',
  'Press A to advance and R to reject, or use the buttons.',
  'Use Prev, Next or the list to go back and change a call.',
  'You have to wait for the rest of your group to finish before moving on.',
  'Your calls are one of the things your group weighs when it makes its final pick.',
];

// Where the group goes once every member has finished their own review.
const NEXT_STEP: Step = 'interview';

const STAGE_NUMBER = SESSION_STAGES.findIndex((stage) => stage.steps.includes('res_1')) + 1;

// OAS-367 adds each job's qualifications; until then the checklist stays hidden.
const QUALIFICATIONS: string[] = [];

type Message = { headline: string; message: string };

export default function ResumesPage() {
  useProgress();
  useCurrentPage('resumepage');
  const socket = useSocket();
  const { user, loading: userLoading } = useAuth();
  const { updateProgress } = useProgressManager();
  const { resumes, failed: resumesFailed } = useResumes(user?.class);
  const resumeIds = useMemo(() => resumes?.map((resume) => resume.id) ?? null, [resumes]);
  const { decisions, loadFailed, saving, save, fetchSaved, setDecisions } = useResumeDecisions(
    user?.id,
    user?.group_id,
    user?.class,
    resumeIds
  );

  const [index, setIndex] = useState<number | null>(null);
  const [checks, setChecks] = useState<Record<number, string[]>>({});
  const [popup, setPopup] = useState<Message | null>(null);
  const [showInstructions, setShowInstructions] = useState(true);
  const [finished, setFinished] = useState(false);
  const [verifyAttempt, setVerifyAttempt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const shownAt = useRef(Date.now());
  const released = useResReviewBarrier(user, finished);
  useShowInstructionsListener(setShowInstructions);

  const total = resumeIds?.length ?? 0;
  const reviewed = decisions && resumeIds ? resumeIds.filter((id) => decisions[id]).length : 0;
  const allDecided = total > 0 && reviewed === total;
  const current = resumes && index !== null ? resumes[index] : undefined;

  useEffect(() => {
    if (index !== null || !resumeIds?.length || !decisions) return;
    setIndex(nextUndecided(resumeIds, decisions, -1) ?? 0);
  }, [index, resumeIds, decisions]);

  useEffect(() => {
    shownAt.current = Date.now();
  }, [index]);

  useEffect(() => {
    if (loadFailed) {
      setPopup({
        headline: 'Earlier calls not loaded',
        message:
          'Your earlier calls could not be loaded, so they show as not reviewed. Any call you make again replaces the old one.',
      });
    }
  }, [loadFailed]);

  // The screen only counts saved calls, but a finish opens the group barrier,
  // so the server is asked to confirm before it is announced.
  useEffect(() => {
    if (!allDecided || saving || finished || !resumeIds) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    fetchSaved().then((saved) => {
      if (cancelled) return;
      if (saved === null) {
        retry = setTimeout(() => setVerifyAttempt((attempt) => attempt + 1), 5000);
        return;
      }
      const missing = resumeIds.filter((id) => !saved[id]).length;
      if (missing === 0) {
        setFinished(true);
        return;
      }
      setDecisions(saved);
      setIndex(nextUndecided(resumeIds, saved, -1));
      setPopup({
        headline: 'Calls not saved',
        message: `${missing} of your calls did not reach the server. Please make them again.`,
      });
    });
    return () => {
      cancelled = true;
      if (retry !== undefined) clearTimeout(retry);
    };
  }, [allDecided, saving, finished, resumeIds, fetchSaved, setDecisions, verifyAttempt]);

  const goToGroupStep = async () => {
    if (!user) return;
    setLeaving(true);
    // Navigate even if the write failed, so the student is not stranded here.
    try {
      await updateProgress(user, NEXT_STEP);
    } catch (err) {
      console.error('Error updating progress after resume review:', err);
    }
    localStorage.setItem('progress', NEXT_STEP);
    window.location.href = STEP_TO_ROUTE[NEXT_STEP];
  };

  const continueToGroup = () => {
    if (!socket || !user) return;
    socket.emit('moveGroup', {
      groupId: user.group_id,
      classId: user.class,
      targetPage: STEP_TO_ROUTE[NEXT_STEP],
    });
    goToGroupStep();
  };

  useEffect(() => {
    if (!socket || !user) return;
    const onPopup = ({ headline, message }: Message) => setPopup({ headline, message });
    const onMoveGroup = ({
      groupId,
      classId,
      targetPage,
    }: {
      groupId: number;
      classId: number;
      targetPage: string;
    }) => {
      if (
        groupId === user.group_id &&
        classId === user.class &&
        targetPage === STEP_TO_ROUTE[NEXT_STEP]
      ) {
        goToGroupStep();
      }
    };
    socket.on('receivePopup', onPopup);
    socket.on('moveGroup', onMoveGroup);
    return () => {
      socket.off('receivePopup', onPopup);
      socket.off('moveGroup', onMoveGroup);
    };
  });

  const decide = async (vote: Decision) => {
    if (!current || !resumeIds || !decisions || index === null || saving || finished) return;
    const seconds = Math.round((Date.now() - shownAt.current) / 1000);
    if (!(await save(current.id, vote, seconds))) {
      setPopup({
        headline: 'Call not saved',
        message: `Your call on ${resumeName(current)} did not save. Check your connection and try again.`,
      });
      return;
    }
    const updated: Decisions = { ...decisions, [current.id]: vote };
    const next = nextUndecided(resumeIds, updated, index);
    if (next !== null) setIndex(next);
  };

  useEffect(() => {
    if (showInstructions || popup) return;
    const onKey = (event: KeyboardEvent) => {
      const vote = shortcutFor(event);
      if (vote) decide(vote);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (userLoading) return <PageLoader />;

  const body = () => {
    if (resumesFailed) {
      return <PanelMessage>Couldn’t load the resumes. Refresh the page to try again.</PanelMessage>;
    }
    if (!resumes || !decisions) return <Spinner label="Loading resumes" className="mt-24" />;
    if (resumes.length === 0) {
      return <PanelMessage>Your instructor hasn’t added any resumes yet.</PanelMessage>;
    }
    const url = current ? `${API_BASE_URL}/${current.file_path}` : null;
    return (
      <div className="flex min-h-0 flex-1 gap-4">
        <ResumeList
          resumes={resumes}
          decisions={decisions}
          currentIndex={index}
          onSelect={setIndex}
          disabled={saving !== null}
        />
        <Card className="flex min-w-0 flex-1 flex-col p-4">
          {current && url && (
            <PdfPreview key={url} url={url} title={current.file_path.split('/').pop() ?? ''} />
          )}
        </Card>
        <div className="flex w-[280px] shrink-0 flex-col gap-4">
          {current && (
            <QualificationsCard
              qualifications={QUALIFICATIONS}
              checked={checks[current.id] ?? []}
              onChange={(checked) => setChecks((prev) => ({ ...prev, [current.id]: checked }))}
            />
          )}
          <DecisionPanel
            saving={saving}
            disabled={!current || finished}
            onDecide={decide}
            onPrev={index ? () => setIndex(index - 1) : undefined}
            onNext={index !== null && index < total - 1 ? () => setIndex(index + 1) : undefined}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-[640px] flex-col gap-5 px-8 py-7">
      <header className="flex items-center gap-6">
        <div className="flex flex-col items-start gap-2">
          <Chip>
            Step {STAGE_NUMBER} of {SESSION_STAGES.length}
          </Chip>
          <h1 className="text-[40px] font-bold leading-[48px] tracking-[-0.01em] text-gray-800">
            Screen the resumes
          </h1>
        </div>
        {total > 0 && (
          <div className="ml-auto flex w-[220px] flex-col gap-1.5">
            <p className="text-[13px] font-bold leading-5 text-gray-800">
              {reviewed} of {total} reviewed
            </p>
            <div
              role="progressbar"
              aria-label="Resumes reviewed"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={reviewed}
              className="h-2 overflow-hidden rounded-full bg-gray-200"
            >
              <div
                className="h-full rounded-full bg-neu-red transition-[width]"
                style={{ width: `${(reviewed / total) * 100}%` }}
              />
            </div>
          </div>
        )}
      </header>

      {body()}

      {showInstructions && (
        <Instructions
          instructions={INSTRUCTIONS}
          onDismiss={() => setShowInstructions(false)}
          title="Resume Review Instructions"
          progress={1}
        />
      )}
      {finished && <GroupWait released={released} leaving={leaving} onContinue={continueToGroup} />}
      {popup && (
        <Popup headline={popup.headline} message={popup.message} onDismiss={() => setPopup(null)} />
      )}
    </div>
  );
}
