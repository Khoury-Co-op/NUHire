'use client';

import { useState } from 'react';
import { API_BASE_URL } from '../../lib/api';
import type { SamplePackLoad } from '../../types';

interface SamplePackButtonProps {
  classId: string;
  /** Called once the request settles, with what to tell the professor. */
  onResult: (popup: { headline: string; message: string }, loaded: boolean) => void;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What to tell the professor after a load, naming any title that blocked a resume. */
const describeLoad = (
  { added, alreadyLoaded, blocked }: SamplePackLoad,
  classId: string
): { headline: string; message: string } => {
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
      added > 0
        ? 'Sample resumes loaded'
        : blocked.length > 0
          ? 'Sample resumes not added'
          : 'Already loaded',
    message: [done, already, skipped].filter(Boolean).join(' '),
  };
};

/** Loads the made-up sample resumes into a class in one click. */
const SamplePackButton = ({ classId, onResult }: SamplePackButtonProps) => {
  const [loading, setLoading] = useState(false);

  const load = async () => {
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
        onResult(
          { headline: 'Error', message: body?.error ?? 'Could not load the sample resumes.' },
          false
        );
        return;
      }
      const loaded = body as SamplePackLoad;
      onResult(describeLoad(loaded, classId), loaded.added > 0);
    } catch (error) {
      console.error('Could not load the sample resumes:', error);
      onResult(
        { headline: 'Error', message: 'Could not reach the server. Please try again.' },
        false
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-6 border-t border-gray-200 pt-6">
      <p className="text-sm text-gray-700 mb-3">
        Add a set of made-up resumes, each marked as fictional, to this class. Students review them
        along with the class&apos;s other resumes.
      </p>
      <button
        onClick={load}
        disabled={loading || !classId}
        className="w-full border-2 border-navy text-navy py-3 rounded-md hover:bg-navy hover:text-white transition duration-200 disabled:opacity-50"
      >
        {loading ? 'Loading sample resumes...' : 'Load sample resumes'}
      </button>
    </div>
  );
};

export default SamplePackButton;
