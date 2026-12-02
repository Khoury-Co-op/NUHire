// src/config/screener.ts
//
// Screens one queued resume with Gemini and stores the result on its
// Screening_Results row. In order:
//
// 1. The guard. While SCREENER_ALLOW_REAL_RESUMES is not exactly "true", which
//    is the default, a resume not queued as sample data is refused: it is
//    never sent, and its row is marked failed so nothing waits on it. Whether
//    it is a sample is read from the row, not taken from the caller.
// 2. The score and keyword lists, from matchKeywords. Gemini explains them and
//    never computes them.
// 3. The call, through askGemini, so the resume is stripped of contact details
//    first. The instructions come from api/GEMINI.md, with the posting and the
//    score added in code.
// 4. The reply is checked against ScreenerReply. A reply that does not match
//    is tried once more. A call that failed for a passing reason, such as a 503
//    or a timeout, is tried again after a backoff, and one that would fail the
//    same way, such as a 400, is not; geminiRetry.ts has the rules. A screen
//    that runs out of tries marks the row failed.
//
// The reply is stored in ai_summary as JSON, holding only ScreenerReply's
// fields.

import { askGemini, GeminiClient, GeminiHttpError } from './gemini';
import { backoffMs, classifyFailure, MAX_CALLS, MAX_UNUSABLE } from './geminiRetry';
import { matchKeywords } from './keywordMatch';
import { screenerInstructions } from './screenerPrompt';
import { ScreeningRepository } from '../repository/screening.repository';
import { ScreeningRun } from '../models/Screening';
import { ScreenerReply } from '../models/ScreenerReply';

/** Off unless set to exactly "true", so a deploy that leaves it unset sends no real resume. */
export const realResumesAllowed = (env: NodeJS.ProcessEnv = process.env): boolean =>
  env.SCREENER_ALLOW_REAL_RESUMES === 'true';

export interface ScreenRequest {
  /** The queued row and the run it was queued on. */
  screen: ScreeningRun;
  job: { title: string; text: string; keywords: readonly string[] };
  /** `names` are the candidate's own, from their Candidates row. */
  resume: { text: string; names: readonly string[] };
}

export interface ScreenerDeps {
  client: GeminiClient;
  screening: ScreeningRepository;
  allowRealResumes?: boolean;
  /** Waits out a backoff. Tests pass one that returns at once. */
  sleep?: (ms: number) => Promise<void>;
  /** For the backoff's jitter: a number in [0, 1), as Math.random returns. */
  random?: () => number;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * - `done`: stored with its score and Gemini's reply
 * - `failed`: Gemini's tries ran out or the failure was permanent, or the prompt
 *   could not be read; the row is failed
 * - `refused`: not sample data while real resumes are off; never sent, the row is failed
 * - `not_queued`: no row for this resume, group and posting; nothing sent or stored
 * - `stale`: queued again while it ran, so its result was dropped for the new run
 */
export type ScreenResult = 'done' | 'failed' | 'refused' | 'not_queued' | 'stale';

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim() !== '');

/** Gemini's reply as a ScreenerReply, or null if it is not one. Other fields are dropped. */
export function parseScreenerReply(raw: string): ScreenerReply | null {
  let reply: unknown;
  try {
    reply = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof reply !== 'object' || reply === null) return null;
  const { strengths, gaps, score_explanation } = reply as Record<string, unknown>;
  if (!isStringList(strengths) || !isStringList(gaps)) return null;
  if (typeof score_explanation !== 'string' || score_explanation.trim() === '') return null;
  return { strengths, gaps, score_explanation };
}

export async function screenResume(
  {
    client,
    screening,
    allowRealResumes = realResumesAllowed(),
    sleep = wait,
    random = Math.random,
  }: ScreenerDeps,
  { screen, job, resume }: ScreenRequest
): Promise<ScreenResult> {
  const { group, jobId, resumeId } = screen;
  const where = `group ${group.groupId}, class ${group.classId}, job ${jobId}, resume ${resumeId}`;

  const isSample = await screening.isSample(group, screen);
  if (isSample === null) return 'not_queued';
  if (isSample === 0 && !allowRealResumes) {
    console.warn(
      `Screener refused ${where}: not sample data, and SCREENER_ALLOW_REAL_RESUMES is off`
    );
    await screening.markFailed(screen);
    return 'refused';
  }

  const match = matchKeywords(resume.text, job.keywords);
  let instructions: string;
  try {
    instructions = await screenerInstructions(job, match);
  } catch (err) {
    console.error(`Screener could not build instructions for ${where}:`, err);
    await screening.markFailed(screen);
    return 'failed';
  }

  const reply = await askUntilValid({ client, sleep, random }, instructions, resume, where);
  if (!reply) {
    console.error(`Screener gave up on ${where}`);
    await screening.markFailed(screen);
    return 'failed';
  }
  // Outside the retries: a failed write must not send the resume to Gemini again.
  const saved = await screening.saveDone(screen, { ...match, ai_summary: JSON.stringify(reply) });
  return saved ? 'done' : 'stale';
}

/**
 * Gemini's reply, asked for until one is a ScreenerReply. Null once the calls
 * run out, the replies were unusable twice, or a call failed in a way a retry
 * cannot fix.
 */
async function askUntilValid(
  { client, sleep, random }: Pick<Required<ScreenerDeps>, 'client' | 'sleep' | 'random'>,
  instructions: string,
  resume: ScreenRequest['resume'],
  where: string
): Promise<ScreenerReply | null> {
  let unusable = 0;
  let retries = 0;
  for (let call = 1; call <= MAX_CALLS; call++) {
    // Undefined when Gemini answered with something that is not a ScreenerReply.
    let failure: unknown;
    try {
      const reply = parseScreenerReply(
        await askGemini(client, instructions, resume.text, resume.names)
      );
      if (reply) return reply;
      console.warn(`Screener call ${call} for ${where}: the reply was not a ScreenerReply`);
    } catch (err) {
      failure = err;
      // The error alone: the request it came from holds the resume.
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(`Screener call ${call} for ${where} failed: ${reason}`);
    }

    const kind = classifyFailure(failure);
    if (kind === 'permanent') return null;
    if (kind === 'unusable' && ++unusable >= MAX_UNUSABLE) return null;
    if (call === MAX_CALLS) return null;
    if (kind === 'transient') {
      retries++;
      const retryAfter = failure instanceof GeminiHttpError ? failure.retryAfterMs : null;
      await sleep(backoffMs(retries, retryAfter, random));
    }
  }
  return null;
}
