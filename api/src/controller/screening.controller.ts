// src/controller/screening.controller.ts

import { Response } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { queueScreens, Screens } from '../config/screeningQueue';
import { parseScreenerReply } from '../config/screener';
import { GroupKey } from '../models/GroupKey';
import { JobScreeningView, ScreeningResult, ScreeningView } from '../models/Screening';
import { dbErrorStatus } from '../config/database';
import { isAdmin } from '../models/User';

// Long enough for any real skill or tool, short enough that a pasted
// paragraph is rejected rather than stored as one keyword.
export const MAX_KEYWORDS = 50;
export const MAX_KEYWORD_LENGTH = 100;

const positiveInt = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** The keywords as sent, trimmed, without blanks; null if they are not a list of strings. */
function parseKeywords(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((word) => typeof word === 'string')) return null;
  const words = value.map((word: string) => word.trim()).filter((word) => word !== '');
  if (words.length > MAX_KEYWORDS || words.some((word) => word.length > MAX_KEYWORD_LENGTH)) {
    return null;
  }
  return words;
}

// The stored reply is checked again on the way out, so a row written by an
// older shape reads as no summary rather than breaking the page.
const toView = (result: ScreeningResult): ScreeningView => ({
  job_id: result.job_id,
  resume_id: result.resume_id,
  status: result.status,
  score: result.score,
  matched_keywords: result.matched_keywords,
  listed_keywords: result.listed_keywords,
  missed_keywords: result.missed_keywords,
  summary:
    result.status === 'done' && result.ai_summary ? parseScreenerReply(result.ai_summary) : null,
});

// 409, like requireStep: the student is not there yet. 403 stays for a class,
// group or job that is not theirs, so the two differ by status, not by message.
const NOT_YET = 'Scores open once you finish your own resume review';
const NOT_YOUR_JOB = "Forbidden: that job is not your group's";

export class ScreeningController {
  constructor(private screens: Screens) {}

  // Scores show only after a student's own votes, so they cannot anchor them
  // (docs/ATS_DECISION.md). The page's redirect reads localStorage, so the
  // server has to hold the line. requireGroupMember has already checked that
  // a professor teaches the class.
  private mayReadScores = (req: AuthRequest, group: GroupKey): Promise<boolean> => {
    if (isAdmin(req.user)) return Promise.resolve(true);
    if (!req.user) return Promise.resolve(false);
    return this.screens.screening.finishedOwnReview(group, req.user);
  };

  // Results are shared by every group assigned a posting, so the group in the
  // URL only proves which class the caller is in. The posting has to be the
  // one this group is assigned, or any student could read another posting's
  // results by changing the id.
  private isGroupsJob = async (group: GroupKey, jobId: number): Promise<boolean> =>
    (await this.screens.screening.assignedJobId(group)) === jobId;

  // PUT /jobs/:job_id/keywords  { class_id, keywords: string[] }
  // A change queues the posting's screens again; an empty list clears them.
  setKeywords = async (req: AuthRequest, res: Response): Promise<void> => {
    const jobId = positiveInt(req.params.job_id);
    const classId = positiveInt(req.body?.class_id);
    const keywords = parseKeywords(req.body?.keywords);
    if (jobId === null || classId === null) {
      res.status(400).json({ error: 'job_id and class_id must be positive integers' });
      return;
    }
    if (keywords === null) {
      res.status(400).json({
        error: `keywords must be a list of up to ${MAX_KEYWORDS} words, each up to ${MAX_KEYWORD_LENGTH} characters`,
      });
      return;
    }

    try {
      const change = await this.screens.screening.replaceJobKeywords(classId, jobId, keywords);
      if (!change) {
        res.status(404).json({ error: 'No such job in this class' });
        return;
      }
      if (change.changed && keywords.length > 0) {
        this.screens.queue.wake();
        // Resumes this posting had no results for yet, if any.
        await queueScreens(this.screens, classId, { jobId });
      }
      res.json({ job_id: jobId, keywords, ...change });
    } catch (err) {
      console.error(`Could not set keywords for job ${jobId} in class ${classId}:`, err);
      res.status(500).json({ error: 'Could not save the keywords' });
    }
  };

  // GET /screening/:classId/:groupId/jobs/:jobId
  // requireGroupMember has checked the class and group against the caller.
  listResults = async (req: AuthRequest, res: Response): Promise<void> => {
    const group = { classId: Number(req.params.classId), groupId: Number(req.params.groupId) };
    const jobId = positiveInt(req.params.jobId);
    if (jobId === null) {
      res.status(400).json({ error: 'jobId must be a positive integer' });
      return;
    }
    try {
      if (!(await this.mayReadScores(req, group))) {
        res.status(409).json({ error: NOT_YET });
        return;
      }
      if (!(await this.isGroupsJob(group, jobId))) {
        res.status(403).json({ error: NOT_YOUR_JOB });
        return;
      }
      const results = await this.screens.screening.listForJob(group.classId, jobId);
      res.json(results.map(toView));
    } catch (err) {
      console.error(`Could not list screening results for job ${jobId}:`, group, err);
      res.status(500).json({ error: 'Could not load the screening results' });
    }
  };

  // GET /screening/:classId/:groupId/jobs/:jobId/resumes/:resumeId
  getResult = async (req: AuthRequest, res: Response): Promise<void> => {
    const group = { classId: Number(req.params.classId), groupId: Number(req.params.groupId) };
    const jobId = positiveInt(req.params.jobId);
    const resumeId = positiveInt(req.params.resumeId);
    if (jobId === null || resumeId === null) {
      res.status(400).json({ error: 'jobId and resumeId must be positive integers' });
      return;
    }
    try {
      if (!(await this.mayReadScores(req, group))) {
        res.status(409).json({ error: NOT_YET });
        return;
      }
      if (!(await this.isGroupsJob(group, jobId))) {
        res.status(403).json({ error: NOT_YOUR_JOB });
        return;
      }
      const result = await this.screens.screening.findOne(group.classId, { jobId, resumeId });
      if (!result) {
        res.status(404).json({ error: 'No screening result for this resume' });
        return;
      }
      res.json(toView(result));
    } catch (err) {
      console.error(
        `Could not load screening result for job ${jobId}, resume ${resumeId}:`,
        group,
        err
      );
      res.status(500).json({ error: 'Could not load the screening result' });
    }
  };

  // GET /screening/class/:classId. Every posting being screened in a class,
  // with its groups, how far its screens have got, and each resume's result.
  // requireClassModerator has checked that the caller teaches the class.
  classResults = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = Number(req.params.classId);
    try {
      const { jobs, resumes, results } = await this.screens.screening.classScreening(classId);
      const byResume = new Map(resumes.map((resume) => [resume.id, resume]));
      const view: JobScreeningView[] = jobs.map((job) => {
        const own = results.filter((result) => result.job_id === job.id);
        const counts = { pending: 0, done: 0, failed: 0, refused: 0, total: own.length };
        for (const result of own) counts[result.status]++;
        return {
          job_id: job.id,
          title: job.title,
          keywords: job.keywords,
          groups: job.groups,
          counts,
          results: own.map((result) => {
            const resume = byResume.get(result.resume_id);
            return {
              ...toView(result),
              name: resume?.name || `Resume ${result.resume_id}`,
              file_path: resume?.file_path ?? null,
            };
          }),
        };
      });
      res.json(view);
    } catch (err) {
      console.error(`Could not load the screener results for class ${classId}:`, err);
      res.status(dbErrorStatus(err)).json({ error: 'Could not load the screener results' });
    }
  };

  // POST /screening/class/:classId/jobs/:jobId/retry. Queues a posting's
  // failed screens again; refused ones stay refused while real resumes are off.
  retryFailed = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = Number(req.params.classId);
    const jobId = positiveInt(req.params.jobId);
    if (jobId === null) {
      res.status(400).json({ error: 'jobId must be a positive integer' });
      return;
    }
    try {
      const requeued = await this.screens.screening.retryFailed(classId, jobId);
      if (requeued === null) {
        res.status(404).json({ error: 'No such job in this class' });
        return;
      }
      if (requeued > 0) this.screens.queue.wake();
      res.json({ job_id: jobId, requeued });
    } catch (err) {
      console.error(
        `Could not retry the failed screens for job ${jobId} in class ${classId}:`,
        err
      );
      res.status(dbErrorStatus(err)).json({ error: 'Could not retry the failed screens' });
    }
  };
}
