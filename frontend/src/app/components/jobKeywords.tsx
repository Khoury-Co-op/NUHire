'use client';

import { useId, useState } from 'react';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { API_BASE_URL } from '@/lib/api';
import Chip from '@/app/components/chip';
import {
  addKeywords,
  describeKeywordSave,
  KeywordChange,
  MAX_KEYWORD_LENGTH,
  sameKeywords,
} from '@/lib/keywords';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black';

interface JobKeywordsProps {
  jobId: number;
  classId: number;
  title: string;
  /** Null or empty: the job's resumes are not screened. */
  keywords: string[] | null;
  onSaved: (keywords: string[]) => void;
}

/**
 * A job's screener keywords on /new-pdf: shown as chips, and edited in place.
 * Saving replaces the list through PUT /jobs/:id/keywords, which screens the
 * job's resumes again; an empty list turns screening off for the job.
 */
const JobKeywords = ({ jobId, classId, title, keywords, onSaved }: JobKeywordsProps) => {
  const saved = keywords ?? [];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>(saved);
  const [entry, setEntry] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const inputId = useId();
  const hintId = useId();

  const startEditing = () => {
    setDraft(saved);
    setEntry('');
    setError(null);
    setStatus(null);
    setEditing(true);
  };

  const add = (text: string) => {
    if (text.trim() === '') return;
    const { list, error: problem } = addKeywords(draft, text);
    setError(problem);
    if (problem) return;
    setDraft(list);
    setEntry('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add(entry);
    } else if (event.key === 'Backspace' && entry === '' && draft.length > 0) {
      setDraft((current) => current.slice(0, -1));
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text');
    if (/[,\n]/.test(text)) {
      event.preventDefault();
      add(entry + text);
    }
  };

  const save = async () => {
    // A word typed but not yet added is part of what the professor means to save.
    const { list, error: problem } = addKeywords(draft, entry);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/jobs/${jobId}/keywords`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ class_id: classId, keywords: list }),
        credentials: 'include',
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setError(body?.error ?? 'Could not save the keywords. Please try again.');
        return;
      }
      const result = body as KeywordChange & { keywords: string[] };
      onSaved(result.keywords);
      setStatus(describeKeywordSave(result, result.keywords.length));
      setEntry('');
      setEditing(false);
    } catch (err) {
      console.error(`Could not save keywords for job ${jobId}:`, err);
      setError('Could not reach the server. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const unchanged = sameKeywords(draft, saved) && entry.trim() === '';

  if (!editing) {
    return (
      <div className="mt-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-700">Screener keywords</p>
            {saved.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`Keywords for ${title}`}>
                {saved.map((word) => (
                  <li key={word}>
                    <Chip>{word}</Chip>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-gray-600">
                None yet, so this job&apos;s resumes are not screened.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={startEditing}
            aria-label={`Edit keywords for ${title}`}
            className={`min-h-11 shrink-0 rounded-md border border-gray-300 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-100 ${FOCUS}`}
          >
            {saved.length > 0 ? 'Edit' : 'Add keywords'}
          </button>
        </div>
        <p role="status" className="mt-2 text-sm text-gray-700 empty:hidden">
          {status}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-gray-300 bg-white p-3">
      <label htmlFor={inputId} className="text-sm font-medium text-gray-700">
        Screener keywords for {title}
      </label>
      <p id={hintId} className="mt-1 text-sm text-gray-600">
        Skills and tools the posting asks for, as a resume would name them. Press Enter or type a
        comma after each one.
      </p>

      {draft.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Keywords to save">
          {draft.map((word) => (
            <li key={word}>
              <button
                type="button"
                onClick={() => setDraft((current) => current.filter((kept) => kept !== word))}
                aria-label={`Remove ${word}`}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-gray-300 bg-gray-50 pl-3.5 pr-3 text-sm text-gray-900 hover:border-gray-500 hover:bg-gray-100 ${FOCUS}`}
              >
                {word}
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
                  <path
                    d="M4 4l8 8M12 4l-8 8"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        id={inputId}
        value={entry}
        onChange={(event) => setEntry(event.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onBlur={() => add(entry)}
        aria-describedby={hintId}
        placeholder="e.g. Python"
        autoComplete="off"
        maxLength={MAX_KEYWORD_LENGTH}
        className="mt-3 min-h-11 w-full rounded-md border border-gray-300 px-3 text-sm text-gray-900 placeholder:text-gray-500 focus:border-black focus:outline-none focus:ring-2 focus:ring-black"
      />

      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {draft.length === 0 && entry.trim() === '' && saved.length > 0 && (
        <p className="mt-2 text-sm text-gray-700">
          Saving an empty list turns screening off for this job and clears its results.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={save}
          disabled={saving || unchanged}
          className={`min-h-11 rounded-md bg-black px-4 text-sm font-medium text-white enabled:hover:bg-opacity-90 disabled:opacity-50 ${FOCUS}`}
        >
          {saving ? 'Saving…' : 'Save keywords'}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={saving}
          className={`min-h-11 rounded-md border border-gray-300 bg-white px-4 text-sm font-medium text-gray-900 enabled:hover:bg-gray-100 disabled:opacity-50 ${FOCUS}`}
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

export default JobKeywords;
