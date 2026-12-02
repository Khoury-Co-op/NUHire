import path from 'path';
import { PrismaDb } from '../config/database';
import { DefaultJob } from '../config/defaultJobs';
import { RESUME_PACK } from '../config/resumePack';
import { RES_REVIEW_BARRIER_STEP } from '../config/socket';
import { STEP_ORDER } from '../config/steps';
import { Prisma, Screening_Results } from '../generated/prisma/client';
import { DbBool } from '../models/DbBool';
import { GroupKey } from '../models/GroupKey';
import { User } from '../models/User';
import { withUniqueRetry } from './writes';
import {
  ClassScreening,
  KeywordChange,
  QueueScope,
  ScreeningInputs,
  ScreeningOutcome,
  ScreeningResult,
  ScreeningRun,
  ScreeningTarget,
} from '../models/Screening';

export interface ScreeningRepository {
  /**
   * Queues every resume in the class against each posting assigned to a
   * group, for postings with keywords, narrowed by `scope`. A posting assigned
   * to several groups is queued once: its results are shared. A resume is
   * sample data when its file is one of the fictional pack's. Skips rows
   * already there; returns how many were queued.
   */
  queueAssigned(classId: number, scope?: QueueScope): Promise<number>;
  /**
   * Replaces a posting's keywords and, in the same transaction, queues every
   * result against it again: pending, result cleared, run one higher. An empty
   * list deletes the results instead, since a posting without keywords is not
   * screened. Nothing changes if the list is the same. Null if the posting is
   * not in this class.
   */
  replaceJobKeywords(
    classId: number,
    jobId: number,
    keywords: string[]
  ): Promise<KeywordChange | null>;
  /**
   * Gives each default posting its keyword list in every class where the
   * posting's keywords were never set. One a professor cleared, an empty list,
   * is left alone. Returns the classes that changed, so their screens can be
   * queued.
   */
  fillDefaultKeywords(defaults: readonly DefaultJob[]): Promise<number[]>;
  /**
   * The pending screen to run next, or null when none is. Screens go in
   * resume order across postings, so every posting's first results land early
   * rather than one posting after another. A posting no group is assigned any
   * more is skipped: nobody would read its results.
   */
  nextPending(): Promise<ScreeningRun | null>;
  /** The posting and resume a screen needs; null if either is gone. */
  inputsFor(jobId: number, resumeId: number): Promise<ScreeningInputs | null>;
  /**
   * Whether the queued resume is sample data, as it was queued: 1 or 0. Null
   * if the resume was never queued against this posting in this class.
   */
  isSample(classId: number, target: ScreeningTarget): Promise<DbBool | null>;
  /** The results against one posting in a class, by resume id. */
  listForJob(classId: number, jobId: number): Promise<ScreeningResult[]>;
  /** The result for one resume against one posting; null if never queued. */
  findOne(classId: number, target: ScreeningTarget): Promise<ScreeningResult | null>;
  /**
   * The id of the posting assigned to this group, or null if it has none. A
   * group reads the results for its own posting only.
   */
  assignedJobId(group: GroupKey): Promise<number | null>;
  /**
   * Whether the student has finished their own resume review in this group:
   * they completed its barrier here, or their Progress in this class and group
   * is past it. A Progress row from another group says nothing about this one.
   */
  finishedOwnReview(group: GroupKey, student: Pick<User, 'id' | 'email'>): Promise<boolean>;
  /**
   * Stores a finished screen on the run it started on. False if the resume
   * was never queued or has been queued again since.
   */
  saveDone(screen: ScreeningRun, outcome: ScreeningOutcome): Promise<boolean>;
  /**
   * Marks a screen failed on the run it started on and clears any earlier
   * result, so a failed row never shows a stale score. False if the resume was
   * never queued or has been queued again since.
   */
  markFailed(screen: ScreeningRun): Promise<boolean>;
  /**
   * Marks a screen refused on the run it started on: the real-resume guard
   * would not send it. False if the resume was never queued or has been
   * queued again since.
   */
  markRefused(screen: ScreeningRun): Promise<boolean>;
  /**
   * Queues every refused screen again, one run higher. For a start with real
   * resumes allowed, when the refusals no longer hold. Returns how many.
   */
  requeueRefused(): Promise<number>;
  /**
   * The class's postings that have keywords or a group, with their groups;
   * its resumes, with their candidates' names; and every result in the class.
   */
  classScreening(classId: number): Promise<ClassScreening>;
  /**
   * Queues a posting's failed screens again, one run higher. Refused ones are
   * left alone: retrying cannot change them while real resumes are off. Null
   * if the posting is not in this class; otherwise how many were queued.
   */
  retryFailed(classId: number, jobId: number): Promise<number | null>;
}

const rowKey = (classId: number, { jobId, resumeId }: ScreeningTarget) => ({
  class: classId,
  job_id: jobId,
  resume_id: resumeId,
});

const runKey = ({ classId, run, ...target }: ScreeningRun) => ({
  ...rowKey(classId, target),
  run,
});

// A JSON column comes back as any JSON value. Only a list of strings is a
// keyword list; anything else reads as none rather than reaching a page.
const keywords = (value: Prisma.JsonValue): string[] =>
  Array.isArray(value) ? value.filter((word): word is string => typeof word === 'string') : [];

// Only the fictional pack counts as sample data. The ten default resumes are
// seeded files too, but most carry realistic contact details and nothing shows
// they were made up, so they are treated as possibly real: refused while
// SCREENER_ALLOW_REAL_RESUMES is off. docs/ATS_DECISION.md has the decision.
const SAMPLE_FILES = new Set(RESUME_PACK.map((pdf) => path.basename(pdf.file_path)));

// Uploads are stored under a random name, so only a pack resume has a pack
// file's name, and only its text is read for the screen.
const isSampleFile = (filePath: string): boolean => SAMPLE_FILES.has(path.basename(filePath));

const CLEARED = {
  score: null,
  matched_keywords: Prisma.DbNull,
  listed_keywords: Prisma.DbNull,
  missed_keywords: Prisma.DbNull,
  ai_summary: null,
};

const toResult = (row: Screening_Results): ScreeningResult => ({
  class: row.class,
  job_id: row.job_id,
  resume_id: row.resume_id,
  status: row.status,
  score: row.score,
  matched_keywords: keywords(row.matched_keywords),
  listed_keywords: keywords(row.listed_keywords),
  missed_keywords: keywords(row.missed_keywords),
  ai_summary: row.ai_summary,
  // Prisma reads tinyint(1) as a boolean; the rest of the API uses 0 or 1.
  is_sample: row.is_sample ? 1 : 0,
});

// replaceJobKeywords runs a transaction, which a transaction client cannot open.
export function createScreeningRepository(db: PrismaDb): ScreeningRepository {
  return {
    queueAssigned: async (classId, { jobId, resumeId, groupIds } = {}) => {
      const assignments = await db.job_Assignment.findMany({
        where: {
          class: classId,
          ...(groupIds && { group: { in: [...groupIds] } }),
          job_descriptions: { is: { ...(jobId !== undefined && { id: jobId }) } },
        },
        select: { job_descriptions: { select: { id: true, keywords: true } } },
      });
      // A posting without keywords is not screened, and one assigned to
      // several groups is screened once.
      const screened = [
        ...new Set(
          assignments.flatMap(({ job_descriptions: job }) =>
            job && keywords(job.keywords).length > 0 ? [job.id] : []
          )
        ),
      ];
      if (screened.length === 0) return 0;

      const resumes = await db.resume_pdfs.findMany({
        where: { class_id: classId, ...(resumeId !== undefined && { id: resumeId }) },
        select: { id: true, file_path: true },
      });
      const data = screened.flatMap((id) =>
        resumes.map((resume) => ({
          ...rowKey(classId, { jobId: id, resumeId: resume.id }),
          is_sample: isSampleFile(resume.file_path),
        }))
      );
      if (data.length === 0) return 0;
      const { count } = await db.screening_Results.createMany({ data, skipDuplicates: true });
      return count;
    },

    replaceJobKeywords: (classId, jobId, list) =>
      withUniqueRetry(() =>
        db.$transaction(async (tx) => {
          const job = await tx.job_descriptions.findFirst({
            where: { id: jobId, class_id: classId },
            select: { keywords: true },
          });
          if (!job) return null;
          const before = keywords(job.keywords);
          // Order doesn't matter to a screen, so a reorder must not re-run the class.
          const same = (a: string[], b: string[]) => a.every((word) => b.includes(word));
          if (before.length === list.length && same(before, list) && same(list, before)) {
            return { changed: false, requeued: 0, cleared: 0 };
          }
          await tx.job_descriptions.update({ where: { id: jobId }, data: { keywords: list } });
          if (list.length === 0) {
            const { count } = await tx.screening_Results.deleteMany({ where: { job_id: jobId } });
            return { changed: true, requeued: 0, cleared: count };
          }
          const { count } = await tx.screening_Results.updateMany({
            where: { job_id: jobId },
            data: { status: 'pending', ...CLEARED, run: { increment: 1 } },
          });
          return { changed: true, requeued: count, cleared: 0 };
        })
      ),

    fillDefaultKeywords: async (defaults) => {
      const changed = new Set<number>();
      for (const job of defaults) {
        // AnyNull: a SQL NULL, or a JSON null written by hand. Both mean never set.
        const unset = { file_path: job.file_path, keywords: { equals: Prisma.AnyNull } };
        const rows = await db.job_descriptions.findMany({
          where: unset,
          select: { class_id: true },
        });
        if (rows.length === 0) continue;
        // The same filter again, so a list a professor saved in between is kept.
        await db.job_descriptions.updateMany({
          where: unset,
          data: { keywords: [...job.keywords] },
        });
        for (const row of rows) changed.add(row.class_id);
      }
      return [...changed];
    },

    nextPending: async () => {
      const row = await db.screening_Results.findFirst({
        where: { status: 'pending', job_descriptions: { Job_Assignment: { some: {} } } },
        orderBy: [{ resume_id: 'asc' }, { job_id: 'asc' }],
        select: { class: true, job_id: true, resume_id: true, run: true },
      });
      return row
        ? {
            classId: row.class,
            jobId: row.job_id,
            resumeId: row.resume_id,
            run: row.run,
          }
        : null;
    },

    inputsFor: async (jobId, resumeId) => {
      const [job, resume] = await Promise.all([
        db.job_descriptions.findUnique({
          where: { id: jobId },
          select: { title: true, extracted_text: true, keywords: true },
        }),
        db.resume_pdfs.findUnique({
          where: { id: resumeId },
          select: { extracted_text: true, Candidates: { select: { f_name: true, l_name: true } } },
        }),
      ]);
      if (!job || !resume) return null;
      return {
        job: { title: job.title, text: job.extracted_text, keywords: keywords(job.keywords) },
        resume: {
          text: resume.extracted_text,
          names: resume.Candidates ? [resume.Candidates.f_name, resume.Candidates.l_name] : [],
        },
      };
    },

    isSample: async (classId, target) => {
      const row = await db.screening_Results.findUnique({
        where: { class_job_id_resume_id: rowKey(classId, target) },
        select: { is_sample: true },
      });
      return row ? (row.is_sample ? 1 : 0) : null;
    },

    listForJob: async (classId, jobId) => {
      const rows = await db.screening_Results.findMany({
        where: { class: classId, job_id: jobId },
        orderBy: { resume_id: 'asc' },
      });
      return rows.map(toResult);
    },

    findOne: async (classId, target) => {
      const row = await db.screening_Results.findUnique({
        where: { class_job_id_resume_id: rowKey(classId, target) },
      });
      return row ? toResult(row) : null;
    },

    assignedJobId: async ({ groupId, classId }) => {
      // One row per group; it names the posting by title within the class.
      const assignment = await db.job_Assignment.findUnique({
        where: { group_class: { group: groupId, class: classId } },
        select: { job_descriptions: { select: { id: true } } },
      });
      return assignment?.job_descriptions?.id ?? null;
    },

    finishedOwnReview: async ({ groupId, classId }, { id, email }) => {
      const [completion, progress] = await Promise.all([
        db.step_Completion.findUnique({
          where: {
            student_id_class_group_id_step: {
              student_id: id,
              class: classId,
              group_id: groupId,
              step: RES_REVIEW_BARRIER_STEP,
            },
          },
          select: { student_id: true },
        }),
        db.progress.findUnique({
          where: { email },
          select: { crn: true, group_id: true, step: true },
        }),
      ]);
      if (completion) return true;
      if (!progress?.step || progress.crn !== classId || progress.group_id !== groupId) {
        return false;
      }
      const order: readonly string[] = STEP_ORDER;
      return order.indexOf(progress.step) > order.indexOf(RES_REVIEW_BARRIER_STEP);
    },

    saveDone: async (screen, outcome) => {
      // The column is tinyint unsigned, so MySQL would store 101 to 255 and
      // round a fraction. Throw rather than return false, which means never queued.
      if (!Number.isInteger(outcome.score) || outcome.score < 0 || outcome.score > 100) {
        throw new RangeError(
          `Screening score must be an integer from 0 to 100, got ${outcome.score}`
        );
      }
      const { count } = await db.screening_Results.updateMany({
        where: runKey(screen),
        data: {
          status: 'done',
          score: outcome.score,
          matched_keywords: outcome.matched_keywords,
          listed_keywords: outcome.listed_keywords,
          missed_keywords: outcome.missed_keywords,
          ai_summary: outcome.ai_summary,
        },
      });
      return count > 0;
    },

    markFailed: async (screen) => {
      const { count } = await db.screening_Results.updateMany({
        where: runKey(screen),
        data: { status: 'failed', ...CLEARED },
      });
      return count > 0;
    },

    markRefused: async (screen) => {
      const { count } = await db.screening_Results.updateMany({
        where: runKey(screen),
        data: { status: 'refused', ...CLEARED },
      });
      return count > 0;
    },

    classScreening: async (classId) => {
      const [jobs, resumes, results] = await Promise.all([
        db.job_descriptions.findMany({
          where: { class_id: classId },
          select: {
            id: true,
            title: true,
            keywords: true,
            Job_Assignment: { select: { group: true } },
          },
          orderBy: { title: 'asc' },
        }),
        db.resume_pdfs.findMany({
          where: { class_id: classId },
          select: {
            id: true,
            file_path: true,
            Candidates: { select: { f_name: true, l_name: true } },
          },
          orderBy: { id: 'asc' },
        }),
        db.screening_Results.findMany({ where: { class: classId }, orderBy: { resume_id: 'asc' } }),
      ]);
      return {
        // A posting with neither keywords nor a group is not being screened.
        jobs: jobs
          .map((job) => ({
            id: job.id,
            title: job.title,
            keywords: keywords(job.keywords),
            groups: job.Job_Assignment.map((assignment) => assignment.group).sort((a, b) => a - b),
          }))
          .filter((job) => job.keywords.length > 0 || job.groups.length > 0),
        resumes: resumes.map((resume) => ({
          id: resume.id,
          name: resume.Candidates
            ? `${resume.Candidates.f_name} ${resume.Candidates.l_name}`.trim()
            : null,
          file_path: resume.file_path,
        })),
        results: results.map(toResult),
      };
    },

    retryFailed: async (classId, jobId) => {
      const job = await db.job_descriptions.findFirst({
        where: { id: jobId, class_id: classId },
        select: { id: true },
      });
      if (!job) return null;
      const { count } = await db.screening_Results.updateMany({
        where: { class: classId, job_id: jobId, status: 'failed' },
        data: { status: 'pending', ...CLEARED, run: { increment: 1 } },
      });
      return count;
    },

    requeueRefused: async () => {
      const { count } = await db.screening_Results.updateMany({
        where: { status: 'refused' },
        data: { status: 'pending', run: { increment: 1 } },
      });
      return count;
    },
  };
}
