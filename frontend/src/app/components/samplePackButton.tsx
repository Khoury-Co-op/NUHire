'use client';

import { useState } from 'react';
import { API_BASE_URL } from '@/lib/api';
import Popup from '@/app/components/popup';
import type { SamplePackInUse, SamplePackLoad, SamplePackPreview } from '@/types';

interface SamplePackButtonProps {
  classId: string;
  /** Called once the request settles, with what to tell the professor. */
  onResult: (popup: { headline: string; message: string }, loaded: boolean) => void;
}

type Message = { headline: string; message: string };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const listOf = (titles: string[]) =>
  titles.length <= 3 ? titles.join(', ') : `${titles.slice(0, 3).join(', ')} and others`;

/** What to tell the professor after a load, naming any title that blocked a resume. */
const describeLoad = (
  { added, alreadyLoaded, blocked, replaced }: SamplePackLoad,
  classId: string
): Message => {
  const swapped = replaced > 0 ? `Removed ${plural(replaced, 'default resume')}.` : '';
  const done =
    added > 0
      ? `Added ${plural(added, 'sample resume')} to class ${classId}.`
      : blocked.length === 0
        ? `Class ${classId} already has every sample resume.`
        : '';
  const already =
    alreadyLoaded > 0 && (added > 0 || blocked.length > 0)
      ? `${alreadyLoaded} ${alreadyLoaded === 1 ? 'was' : 'were'} already there.`
      : '';
  const skipped =
    blocked.length > 0
      ? `Not added: ${blocked.join(', ')}, because another resume in this class already has ` +
        `${blocked.length === 1 ? 'that title. Rename that resume' : 'those titles. Rename those resumes'}, then load again.`
      : '';
  return {
    headline:
      added > 0 || replaced > 0
        ? 'Sample resumes loaded'
        : blocked.length > 0
          ? 'Sample resumes not added'
          : 'Already loaded',
    message: [swapped, done, already, skipped].filter(Boolean).join(' '),
  };
};

/** Why the swap is refused, naming the student work in the way. */
const describeInUse = ({ votes, ratings, offers }: SamplePackInUse, classId: string): Message => {
  const work = [
    votes > 0 && plural(votes, 'vote'),
    ratings > 0 && plural(ratings, 'interview rating'),
    offers > 0 && plural(offers, 'offer'),
  ].filter(Boolean);
  return {
    headline: 'Sample resumes not loaded',
    message:
      `Students in class ${classId} have already worked on its default resumes ` +
      `(${work.join(', ')}). Swapping them out would leave that work pointing at resumes ` +
      'that are gone, so nothing was changed.',
  };
};

/**
 * Swaps a class's default resumes for the made-up sample resumes, so the
 * class still has ten for the review step. Removing the defaults asks first,
 * naming them; a class without them gets the pack straight away.
 */
const SamplePackButton = ({ classId, onResult }: SamplePackButtonProps) => {
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState<SamplePackPreview | null>(null);

  const fail = (message: string) => onResult({ headline: 'Error', message }, false);

  const load = async () => {
    setConfirming(null);
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/resume_pdf/sample-pack`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ class_id: Number(classId) }),
        credentials: 'include',
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        fail(body?.error ?? 'Could not load the sample resumes.');
        return;
      }
      const loaded = body as SamplePackLoad;
      onResult(describeLoad(loaded, classId), loaded.added > 0 || loaded.replaced > 0);
    } catch (error) {
      console.error('Could not load the sample resumes:', error);
      fail('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Asks the server what a load would do before doing anything, so the
  // confirmation names the resumes it removes rather than a fixed list.
  const start = async () => {
    setLoading(true);
    let plan: SamplePackPreview;
    try {
      const response = await fetch(
        `${API_BASE_URL}/resume_pdf/sample-pack/${encodeURIComponent(classId)}`,
        { credentials: 'include' }
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        fail(body?.error ?? 'Could not check the sample resumes.');
        setLoading(false);
        return;
      }
      plan = body as SamplePackPreview;
    } catch (error) {
      console.error('Could not check the sample resumes:', error);
      fail('Could not reach the server. Please try again.');
      setLoading(false);
      return;
    }

    if (plan.inUse) {
      onResult(describeInUse(plan.inUse, classId), false);
      setLoading(false);
      return;
    }
    if (plan.replaces.length > 0) {
      setLoading(false);
      setConfirming(plan);
      return;
    }
    await load();
  };

  return (
    <div className="mt-6 border-t border-gray-200 pt-6">
      <p className="text-sm text-gray-700 mb-3">
        Swap this class&apos;s default resumes for ten made-up ones, each marked as fictional. The
        screener can read these, since none belongs to a real person.
      </p>
      <button
        onClick={start}
        disabled={loading || !classId}
        className="w-full border-2 border-black text-black py-3 rounded-md enabled:hover:bg-black enabled:hover:text-white transition duration-200 disabled:opacity-50"
      >
        {loading ? 'Loading sample resumes...' : 'Use sample resumes'}
      </button>

      {confirming && (
        <Popup
          headline="Swap in the sample resumes?"
          message={
            `This removes ${plural(confirming.replaces.length, 'default resume')} from class ` +
            `${classId} (${listOf(confirming.replaces)}) and adds ` +
            `${plural(confirming.adds, 'sample resume')} in their place. No student has worked ` +
            'on the defaults yet, so nothing of theirs is lost, and the default files stay ' +
            'available to other classes.'
          }
          confirmLabel="Swap resumes"
          onConfirm={load}
          onDismiss={() => setConfirming(null)}
        />
      )}
    </div>
  );
};

export default SamplePackButton;
