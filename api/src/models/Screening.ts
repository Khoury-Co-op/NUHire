import { DbBool } from './DbBool';
import { ScreenerReply } from './ScreenerReply';

/**
 * `refused`: never sent, because the resume is not sample data and
 * SCREENER_ALLOW_REAL_RESUMES is off. Unlike `failed`, trying again cannot
 * change it while the setting stays off.
 */
export type ScreeningStatus = 'pending' | 'done' | 'failed' | 'refused';

/**
 * A row of `Screening_Results`: one resume screened against one posting, in
 * one class. Every group assigned the posting reads the same row.
 */
export interface ScreeningResult {
  class: number;
  job_id: number;
  resume_id: number;
  status: ScreeningStatus;
  /** 0 to 100; null until the screen is done. */
  score: number | null;
  /**
   * Empty until the screen is done. `matched` are the keywords the resume
   * shows in its experience, projects or education; `listed` the ones it only
   * names in a skills list or summary, which count half.
   */
  matched_keywords: string[];
  listed_keywords: string[];
  missed_keywords: string[];
  ai_summary: string | null;
  is_sample: DbBool;
}

/** Which resume, screened against which posting. One object, so the two ids cannot be swapped. */
export interface ScreeningTarget {
  jobId: number;
  resumeId: number;
}

/** What a finished screen stores. */
export type ScreeningOutcome = Pick<
  ScreeningResult,
  'matched_keywords' | 'listed_keywords' | 'missed_keywords' | 'ai_summary'
> & { score: number };

/**
 * One queued screen: a row's key and the run it was queued on. A result is
 * saved only to the run it started on, so a re-run is never overwritten.
 */
export interface ScreeningRun extends ScreeningTarget {
  classId: number;
  run: number;
}

/** What a screen needs. Text is null until extracted from the PDF. */
export interface ScreeningInputs {
  job: { title: string; text: string | null; keywords: string[] };
  /** `names` are the candidate's own, from their Candidates row. */
  resume: { text: string | null; names: string[] };
}

/** Which assigned groups and resumes to queue; each field left out means all. */
export interface QueueScope {
  jobId?: number;
  resumeId?: number;
  groupIds?: readonly number[];
}

/** What replacing a posting's keywords did to its results. */
export interface KeywordChange {
  /** False when the new list was the same, so nothing was touched. */
  changed: boolean;
  /** Results queued again against the new keywords. */
  requeued: number;
  /** Results deleted because the posting now has no keywords. */
  cleared: number;
}

/**
 * A result as the read endpoints send it. `summary` is Gemini's reply, null
 * until the screen is done; `score` and the keyword lists are from code.
 */
export interface ScreeningView {
  job_id: number;
  resume_id: number;
  status: ScreeningStatus;
  score: number | null;
  matched_keywords: string[];
  listed_keywords: string[];
  missed_keywords: string[];
  summary: ScreenerReply | null;
}

/** A posting in a class, as the teacher's screener view needs it. */
export interface ClassJob {
  id: number;
  title: string;
  keywords: string[];
  /** The groups assigned the posting, in order. */
  groups: number[];
}

/** A resume in a class, with its candidate's name when it has one. */
export interface ClassResume {
  id: number;
  name: string | null;
  file_path: string;
}

/** Everything the teacher's screener view shows for one class. */
export interface ClassScreening {
  jobs: ClassJob[];
  resumes: ClassResume[];
  results: ScreeningResult[];
}

/** One posting's screening in a class, as GET /screening/class/:classId sends it. */
export interface JobScreeningView {
  job_id: number;
  title: string;
  keywords: string[];
  groups: number[];
  /** How many of the posting's results are in each status. */
  counts: Record<ScreeningStatus, number> & { total: number };
  /** Each result with its candidate, by resume id. */
  results: (ScreeningView & { name: string; file_path: string | null })[];
}
