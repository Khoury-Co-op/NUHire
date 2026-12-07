import { DbClient, DEFAULT_RESUME_PDFS, PrismaDb } from '../config/database';
import {
  DefaultsInUse,
  PackLoadResult,
  PackPreview,
  PackResume,
  PackResumeWithText,
} from '../models/ResumePack';
import { withUniqueRetry } from './writes';

export interface ResumePackRepository {
  /**
   * What `load` would do, without doing it: the default resumes it would
   * replace, how many pack resumes it would add, and any student work that
   * would stop it.
   */
  preview(classId: number, resumes: readonly PackResume[]): Promise<PackPreview>;
  /**
   * Swaps the class's default resumes for the pack, so the class still has
   * ten for the review step. The defaults still in the class are removed, with
   * their candidates, interview videos and screening results, and each pack
   * resume the class does not have yet is added with its candidate. Only rows
   * go: the default PDFs are shared by every class and stay on disk.
   *
   * Refused, changing nothing, once a student has voted on a default resume,
   * rated its candidate or made it an offer: that work would be left pointing
   * at a resume that is gone.
   *
   * A pack resume already there, same title and file, is left alone, so
   * loading twice adds nothing. A title another resume in the class holds is
   * blocked: titles are unique per class, so the pack resume cannot be added
   * under it.
   */
  load(classId: number, resumes: readonly PackResumeWithText[]): Promise<PackLoadResult>;
}

const DEFAULT_FILES = DEFAULT_RESUME_PDFS.map((pdf) => pdf.file_path);

/** The class's default resumes, by id and title. */
const defaultsIn = (db: DbClient, classId: number) =>
  db.resume_pdfs.findMany({
    where: { class_id: classId, file_path: { in: DEFAULT_FILES } },
    select: { id: true, title: true },
    orderBy: { id: 'asc' },
  });

/**
 * Student work on these resumes in this class, or null if there is none.
 * Ratings and offers name a candidate by its resume's id.
 */
async function workOn(
  db: DbClient,
  classId: number,
  resumeIds: number[]
): Promise<DefaultsInUse | null> {
  if (resumeIds.length === 0) return null;
  const [votes, ratings, offers] = await Promise.all([
    db.resume.count({ where: { class: classId, resume_number: { in: resumeIds } } }),
    db.interviewPage.count({ where: { class: classId, candidate_id: { in: resumeIds } } }),
    db.offers.count({ where: { class_id: classId, candidate_id: { in: resumeIds } } }),
  ]);
  return votes + ratings + offers > 0 ? { votes, ratings, offers } : null;
}

/** The class's resumes that share a title with the pack, as title and file. */
async function heldTitles(db: DbClient, classId: number, resumes: readonly PackResume[]) {
  const present = await db.resume_pdfs.findMany({
    where: { class_id: classId, title: { in: resumes.map((resume) => resume.title) } },
    select: { title: true, file_path: true },
  });
  return new Map(present.map((row) => [row.title, row.file_path]));
}

export function createResumePackRepository(db: PrismaDb): ResumePackRepository {
  return {
    preview: async (classId, resumes) => {
      const [defaults, held] = await Promise.all([
        defaultsIn(db, classId),
        heldTitles(db, classId, resumes),
      ]);
      return {
        replaces: defaults.map((resume) => resume.title),
        adds: resumes.filter((resume) => !held.has(resume.title)).length,
        inUse: await workOn(
          db,
          classId,
          defaults.map((resume) => resume.id)
        ),
      };
    },

    // One transaction, so the check for student work and the swap see the
    // same rows, and a failure never leaves the class with neither the
    // defaults nor the pack, or a resume with no candidate. Two loads at once
    // both see no pack rows; the second then loses on title_class_unique and
    // the retry finds the first one's resumes.
    load: (classId, resumes) =>
      withUniqueRetry(() =>
        db.$transaction(async (tx) => {
          const defaults = await defaultsIn(tx, classId);
          const ids = defaults.map((resume) => resume.id);
          const inUse = await workOn(tx, classId, ids);
          if (inUse) return { inUse };
          // The count, not ids.length: a load racing this one may have removed
          // them first, and each removal is reported by one load only.
          const { count: replaced } =
            ids.length > 0
              ? await tx.resume_pdfs.deleteMany({ where: { id: { in: ids } } })
              : { count: 0 };

          const held = await heldTitles(tx, classId, resumes);
          const missing = resumes.filter((resume) => !held.has(resume.title));
          const blocked = resumes
            .filter(
              (resume) => held.has(resume.title) && held.get(resume.title) !== resume.file_path
            )
            .map((resume) => resume.title);
          for (const resume of missing) {
            const { id } = await tx.resume_pdfs.create({
              data: {
                title: resume.title,
                file_path: resume.file_path,
                class_id: classId,
                extracted_text: resume.extracted_text,
              },
              select: { id: true },
            });
            await tx.candidates.create({
              data: {
                resume_id: id,
                f_name: resume.f_name,
                l_name: resume.l_name,
                interview: resume.interview,
              },
            });
          }
          return {
            loaded: {
              added: missing.length,
              alreadyLoaded: resumes.length - missing.length - blocked.length,
              blocked,
              replaced,
            },
          };
        })
      ),
  };
}
