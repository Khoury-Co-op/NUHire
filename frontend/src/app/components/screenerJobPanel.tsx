'use client';

import { useId, useState } from 'react';
import Chip from '@/app/components/chip';
import ScreenerCard from '@/app/components/screenerCard';
import { FOCUS } from '@/app/components/screenerStates';
import { retryFailedScreens } from '@/hooks/useClassScreening';
import { orderForScreen } from '@/hooks/useScreeningResults';
import type { JobScreening } from '@/types';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const groupList = (groups: number[]) =>
  groups.length === 0
    ? 'No group has this job yet'
    : `${groups.length === 1 ? 'Group' : 'Groups'} ${groups.join(', ')}`;

/** One posting's screening for its professor: who has it, how far it has got, each result. */
const ScreenerJobPanel = ({
  job,
  classId,
  onChanged,
}: {
  job: JobScreening;
  classId: string;
  /** Called after a retry, so the page can load the new statuses. */
  onChanged: () => Promise<void>;
}) => {
  const [open, setOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const resultsId = useId();
  const { done, pending, failed, refused, total } = job.counts;
  const shareDone = total === 0 ? 0 : Math.round((100 * done) / total);

  const retry = async () => {
    setRetrying(true);
    setStatus(null);
    const requeued = await retryFailedScreens(classId, job.job_id);
    // The new counts land with the message, not after it.
    await onChanged();
    setRetrying(false);
    setStatus(
      requeued === null
        ? 'Could not retry the failed screens. Please try again.'
        : requeued === 0
          ? 'Nothing had failed by the time you asked.'
          : `${plural(requeued, 'resume')} queued to screen again.`
    );
  };

  const candidates = orderForScreen(
    job.results.map((result) => ({ ...result, filePath: result.file_path }))
  );

  return (
    <section
      aria-labelledby={`${resultsId}-title`}
      className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6"
    >
      <header className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 id={`${resultsId}-title`} className="text-xl font-bold leading-7 text-gray-800">
            {job.title}
          </h2>
          <p className="text-[0.8125rem] leading-5 text-gray-600">
            {groupList(job.groups)} ·{' '}
            {job.keywords.length > 0
              ? plural(job.keywords.length, 'keyword')
              : 'No keywords, so not screened'}
          </p>
        </div>
        {total > 0 &&
          (pending > 0 ? (
            <Chip kind="info">Screening</Chip>
          ) : done === total ? (
            <Chip kind="success">All screened</Chip>
          ) : (
            <Chip>Finished</Chip>
          ))}
      </header>

      {total === 0 ? (
        <p className="text-[0.9375rem] leading-6 text-gray-600">
          {job.keywords.length === 0
            ? 'Add keywords to this job on the upload page to screen its resumes.'
            : job.groups.length === 0
              ? 'Its resumes are screened once a group is given this job.'
              : 'Its resumes are queued and will start screening shortly.'}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <div
            role="progressbar"
            aria-label={`${job.title}: resumes screened`}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            className="h-2 overflow-hidden rounded-full bg-gray-100"
          >
            <div className="h-full rounded-full bg-neu-red" style={{ width: `${shareDone}%` }} />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] leading-5 text-gray-700">
            <li>
              <span className="font-bold tabular-nums">{done}</span> of {total} screened
            </li>
            {pending > 0 && (
              <li>
                <span className="font-bold tabular-nums">{pending}</span> screening
              </li>
            )}
            {failed > 0 && (
              <li className="text-red-700">
                <span className="font-bold tabular-nums">{failed}</span> failed
              </li>
            )}
            {refused > 0 && (
              <li>
                <span className="font-bold tabular-nums">{refused}</span> not screened, as real
                resumes are off
              </li>
            )}
          </ul>
        </div>
      )}

      {(failed > 0 || status) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          {failed > 0 && (
            <button
              type="button"
              onClick={retry}
              disabled={retrying}
              aria-busy={retrying}
              className={`min-h-11 self-start rounded-[10px] border border-neu-red bg-white px-5 py-2.5 text-[0.9375rem] font-bold leading-6 text-neu-red enabled:hover:bg-red-50 disabled:cursor-wait disabled:opacity-60 ${FOCUS}`}
            >
              {retrying ? 'Retrying…' : `Retry ${plural(failed, 'failed screen')}`}
            </button>
          )}
          <p role="status" className="text-[0.8125rem] leading-5 text-gray-700 empty:hidden">
            {status}
          </p>
        </div>
      )}

      {total > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={resultsId}
            onClick={() => setOpen((value) => !value)}
            className={`flex min-h-11 items-center justify-between rounded-[10px] border-t border-gray-100 pt-3 text-left text-[0.9375rem] font-medium leading-6 text-gray-700 hover:text-neu-red ${FOCUS}`}
          >
            {open ? 'Hide the results' : `Show all ${plural(total, 'result')}`}
            <svg
              viewBox="0 0 16 16"
              className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 6l4 4 4-4"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <div id={resultsId} hidden={!open} className="grid gap-4 md:grid-cols-2">
            {open &&
              candidates.map((candidate) => (
                <ScreenerCard key={candidate.resume_id} candidate={candidate} />
              ))}
          </div>
        </>
      )}
    </section>
  );
};

export default ScreenerJobPanel;
