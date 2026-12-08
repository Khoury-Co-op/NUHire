'use client';
export const dynamic = 'force-dynamic';

import { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { draftFor, firstUnratedIndex, nextUnwatched } from '@/lib/interviewRating';
import { useProgress } from '@/hooks/useProgress';
import { useCurrentPage } from '@/hooks/useCurrentPage';
import { useInterviewCandidates } from '@/hooks/useInterviewCandidates';
import { useInterviewProgress } from '@/hooks/useInterviewProgress';
import { useInterviewGate } from '@/hooks/useInterviewGate';
import { useCurveballVotes } from '@/hooks/useCurveballVotes';
import { useShowInstructionsListener } from '@/hooks/useShowInstructionsListener';
import { useAuth } from '@/app/components/AuthContext';
import { useSocket } from '@/app/components/socketContext';
import { SESSION_STAGES } from '@/app/components/session/sessionSteps';
import Popup from '@/app/components/popup';
import Instructions from '@/app/components/instructions';
import Chip from '@/app/components/chip';
import PanelMessage from '@/app/components/PanelMessage';
import { PageLoader, Spinner } from '@/app/components/spinner';
import CandidateList from '@/app/components/interview/CandidateList';
import InterviewVideo from '@/app/components/interview/InterviewVideo';
import VerdictCard from '@/app/components/interview/VerdictCard';
import GroupWait from '@/app/components/resumeReview/GroupWait';

const INSTRUCTIONS = [
  'Watch the interview of each candidate your group advanced.',
  'Decide how each one did: Strong, Mixed or Weak.',
  'Save & next candidate saves your call and moves on. Pick a candidate on the left to go back and change a call.',
  'Use the notebook for notes, the job description and the resumes.',
  'You have to wait for the rest of your group to finish before the final pick.',
];

const STAGE_NUMBER = SESSION_STAGES.findIndex((stage) => stage.steps.includes('interview')) + 1;

// The same source as the resume screen's checklist: OAS-367 adds each job's
// qualifications, and until then the checklist stays hidden.
const QUALIFICATIONS: string[] = [];

const FINISH_RETRY_MS = 5000;

type Message = { headline: string; message: string };

export default function InterviewPage() {
  useProgress();
  useCurrentPage('interviewpage');
  const socket = useSocket();
  const { user, loading: userLoading } = useAuth();
  const { candidates, failed: candidatesFailed } = useInterviewCandidates(user);
  const { calls, loadFailed, drafts, setDraft, save, saving, clearSavedProgress } =
    useInterviewProgress(user?.id, candidates);

  const [index, setIndex] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [finishAttempt, setFinishAttempt] = useState(0);
  const [popup, setPopup] = useState<Message | null>(null);
  const [showInstructions, setShowInstructions] = useState(true);
  const gate = useInterviewGate(user, finished);
  useCurveballVotes(user, !!candidates?.length);
  useShowInstructionsListener(setShowInstructions);

  const ids = useMemo(() => candidates?.map((c) => c.resume_id) ?? [], [candidates]);
  const total = ids.length;
  const watched = calls ? ids.filter((id) => calls[id]).length : 0;
  const allWatched = total > 0 && watched === total;
  const current = candidates && index !== null ? candidates[index] : undefined;

  // Starts at the first candidate the server has no call for, so a refresh or
  // another browser carries on where the student left off.
  useEffect(() => {
    if (index !== null || !candidates?.length || !calls) return;
    const first = firstUnratedIndex(candidates, Object.keys(calls).map(Number));
    setIndex(first === candidates.length ? 0 : first);
  }, [index, candidates, calls]);

  useEffect(() => {
    if (loadFailed) {
      setPopup({
        headline: 'Earlier calls not loaded',
        message:
          'Your earlier calls could not be loaded, so they show as not watched. Any call you make again replaces the old one.',
      });
    }
  }, [loadFailed]);

  // Every call is saved, whether just now or before a refresh, so the student
  // is done with the step and joins the group gate. A failed write is retried,
  // since the gate waits on it.
  useEffect(() => {
    if (!allWatched || finished) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/interview/status/finished`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ finished: 1 }),
        });
        if (!res.ok) throw new Error(`Marking interviews finished failed with ${res.status}`);
        if (cancelled) return;
        clearSavedProgress();
        setFinished(true);
      } catch (err) {
        console.error('Error marking interviews finished:', err);
        if (cancelled) return;
        if (finishAttempt === 0) {
          setPopup({
            headline: 'Not marked finished yet',
            message:
              'Your calls are saved, but telling your group you finished failed. It will keep trying.',
          });
        }
        retry = setTimeout(() => setFinishAttempt((attempt) => attempt + 1), FINISH_RETRY_MS);
      }
    })();
    return () => {
      cancelled = true;
      if (retry !== undefined) clearTimeout(retry);
    };
  }, [allWatched, finished, finishAttempt, clearSavedProgress]);

  useEffect(() => {
    if (!socket) return;
    const onPopup = ({ headline, message }: Message) => setPopup({ headline, message });
    socket.on('receivePopup', onPopup);
    return () => {
      socket.off('receivePopup', onPopup);
    };
  }, [socket]);

  const draft = current && calls ? draftFor(current.resume_id, drafts, calls) : null;
  const last = !!current && !!calls && ids.every((id) => id === current.resume_id || calls[id]);

  const saveAndNext = async () => {
    if (!current || !draft?.verdict || index === null || finished) return;
    const updated = await save(current.resume_id, draft.verdict, draft.heard);
    if (!updated) {
      setPopup({
        headline: 'Call not saved',
        message: `Your call on ${current.name} did not save. Check your connection and try again.`,
      });
      return;
    }
    const next = nextUnwatched(ids, updated, index);
    if (next !== null) setIndex(next);
  };

  if (userLoading) return <PageLoader />;

  const body = () => {
    if (candidatesFailed) {
      return (
        <PanelMessage>Couldn’t load the interviews. Refresh the page to try again.</PanelMessage>
      );
    }
    if (candidates?.length === 0) {
      return (
        <PanelMessage>
          Your group didn’t advance any candidates, so there are no interviews to watch. Ask your
          instructor.
        </PanelMessage>
      );
    }
    if (!candidates || !calls || !current || !draft || index === null) {
      return <Spinner label="Loading interviews" className="mt-24" />;
    }
    return (
      <div className="flex min-h-0 flex-1 gap-4">
        <CandidateList
          candidates={candidates}
          calls={calls}
          currentIndex={index}
          onSelect={setIndex}
          disabled={saving || finished}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <InterviewVideo candidate={current} />
          <VerdictCard
            draft={draft}
            qualifications={QUALIFICATIONS}
            onChange={(next) => setDraft(current.resume_id, next)}
            onSave={saveAndNext}
            saving={saving}
            disabled={finished}
            last={last}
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
            Watch the interviews
          </h1>
        </div>
        {total > 0 && calls && (
          <div className="ml-auto flex w-[220px] flex-col gap-1.5">
            <p className="text-[13px] font-bold leading-5 text-gray-800">
              {watched} of {total} watched
            </p>
            <div
              role="progressbar"
              aria-label="Interviews watched"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={watched}
              className="h-2 overflow-hidden rounded-full bg-gray-200"
            >
              <div
                className="h-full rounded-full bg-neu-red transition-[width]"
                style={{ width: `${(watched / total) * 100}%` }}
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
          title="Interview Instructions"
          progress={2}
        />
      )}
      {finished && (
        <GroupWait
          released={gate.released}
          leaving={gate.leaving}
          count={gate.count}
          total={gate.total}
          onContinue={gate.continueToOffer}
          doneMessage="Everyone has watched the interviews."
          continueLabel="Continue to the final pick"
          nextStep="The final pick"
        />
      )}
      {popup && (
        <Popup headline={popup.headline} message={popup.message} onDismiss={() => setPopup(null)} />
      )}
    </div>
  );
}
