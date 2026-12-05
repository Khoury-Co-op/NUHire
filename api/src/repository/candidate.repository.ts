import { DbClient } from '../config/database';
import { Candidate, CandidateListing, CandidateWithFile } from '../models/Candidate';

export interface CandidateRepository {
  /** The candidates for these resumes, by first then last name. */
  listed(resumeIds: number[]): Promise<CandidateListing[]>;
  /** The candidates for every resume a student in the class has voted on. */
  votedOnInClass(classId: number): Promise<CandidateListing[]>;
  byResumeId(resumeId: number): Promise<Candidate | null>;
  withFile(resumeId: number): Promise<CandidateWithFile | null>;
}

// Selecting the columns keeps a column added later out of the response until
// someone adds it to `Candidate` on purpose.
const CANDIDATE_COLUMNS = {
  id: true,
  resume_id: true,
  interview: true,
  f_name: true,
  l_name: true,
} as const;

export function createCandidateRepository(db: DbClient): CandidateRepository {
  const listed = async (resumeIds: number[]): Promise<CandidateListing[]> => {
    const rows = await db.candidates.findMany({
      where: { resume_id: { in: resumeIds } },
      select: {
        resume_id: true,
        f_name: true,
        l_name: true,
        Resume_pdfs: { select: { title: true } },
      },
      orderBy: [{ f_name: 'asc' }, { l_name: 'asc' }],
    });
    return rows.map(({ resume_id, f_name, l_name, Resume_pdfs }) => ({
      id: resume_id,
      f_name,
      l_name,
      resume_id,
      title: Resume_pdfs.title,
    }));
  };

  return {
    listed,

    // `Resume.resume_number` has no foreign key to the candidate, so the
    // resumes are read first and their candidates second.
    votedOnInClass: async (classId) => {
      const votes = await db.resume.findMany({
        where: { Users: { class: classId } },
        distinct: ['resume_number'],
        select: { resume_number: true },
      });
      return listed(votes.map((vote) => vote.resume_number));
    },

    byResumeId: (resumeId) =>
      db.candidates.findUnique({ where: { resume_id: resumeId }, select: CANDIDATE_COLUMNS }),

    withFile: async (resumeId) => {
      const row = await db.candidates.findUnique({
        where: { resume_id: resumeId },
        select: { ...CANDIDATE_COLUMNS, Resume_pdfs: { select: { file_path: true, title: true } } },
      });
      if (!row) {
        return null;
      }
      const { Resume_pdfs, ...candidate } = row;
      return { ...candidate, ...Resume_pdfs };
    },
  };
}
