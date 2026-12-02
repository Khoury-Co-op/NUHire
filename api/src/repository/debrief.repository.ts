import { DbClient } from '../config/database';
import { ClassDebrief, DebriefGroup, DebriefInterview, DebriefResumeVote } from '../models/Debrief';

export interface DebriefRepository {
  /** Every group in the class with its votes, interview totals and offer. */
  forClass(classId: number): Promise<ClassDebrief>;
}

// The same cut-off the offer page uses (frontend/src/lib/ratings.ts): a No Show
// curveball writes -10000 on every rating, so any total this low is one.
const NO_SHOW_THRESHOLD = -1000;

/** The rows the debrief is built from, as the repository reads them. */
export interface DebriefRows {
  students: { group_id: number | null }[];
  votes: { group_id: number; resume_number: number; vote: 'yes' | 'no' | 'unanswered' }[];
  ratings: RatingRow[];
  curveballs: RatingRow[];
  offers: { group_id: number; candidate_id: number; status: 'pending' | 'accepted' | 'rejected' }[];
  names: Map<number, string>;
}

interface RatingRow {
  group_id: number;
  candidate_id: number;
  question1: number;
  question2: number;
  question3: number;
  question4: number;
}

const ratingSum = (r: RatingRow): number => r.question1 + r.question2 + r.question3 + r.question4;

/** Folds the class's rows into one entry per group. Pure, so it is tested alone. */
export function summarizeDebrief(classId: number, rows: DebriefRows): ClassDebrief {
  const nameOf = (id: number) => rows.names.get(id) ?? `Candidate ${id}`;
  const groups = new Map<number, DebriefGroup>();
  const groupFor = (groupId: number): DebriefGroup => {
    let group = groups.get(groupId);
    if (!group) {
      group = { groupId, students: 0, resumeVotes: [], interviews: [], offer: null };
      groups.set(groupId, group);
    }
    return group;
  };

  for (const s of rows.students) {
    if (s.group_id !== null) {
      groupFor(s.group_id).students += 1;
    }
  }

  const votes = new Map<string, DebriefResumeVote>();
  for (const v of rows.votes) {
    if (v.vote === 'unanswered') {
      continue;
    }
    const key = `${v.group_id}:${v.resume_number}`;
    let entry = votes.get(key);
    if (!entry) {
      entry = { candidateId: v.resume_number, name: nameOf(v.resume_number), yes: 0, voters: 0 };
      votes.set(key, entry);
      groupFor(v.group_id).resumeVotes.push(entry);
    }
    entry.voters += 1;
    if (v.vote === 'yes') {
      entry.yes += 1;
    }
  }

  const interviews = new Map<string, DebriefInterview>();
  const interviewFor = (groupId: number, candidateId: number): DebriefInterview => {
    const key = `${groupId}:${candidateId}`;
    let entry = interviews.get(key);
    if (!entry) {
      entry = { candidateId, name: nameOf(candidateId), total: 0, raters: 0, noShow: false };
      interviews.set(key, entry);
      groupFor(groupId).interviews.push(entry);
    }
    return entry;
  };
  for (const r of rows.ratings) {
    const entry = interviewFor(r.group_id, r.candidate_id);
    entry.total += ratingSum(r);
    entry.raters += 1;
  }
  // A curveball only counts for a candidate the group actually rated, as on the
  // offer page, where it adjusts an existing total.
  for (const c of rows.curveballs) {
    const entry = interviews.get(`${c.group_id}:${c.candidate_id}`);
    if (entry) {
      entry.total += ratingSum(c);
    }
  }

  for (const o of rows.offers) {
    groupFor(o.group_id).offer = {
      candidateId: o.candidate_id,
      name: nameOf(o.candidate_id),
      status: o.status,
    };
  }

  const sorted = [...groups.values()].sort((a, b) => a.groupId - b.groupId);
  for (const g of sorted) {
    g.resumeVotes.sort((a, b) => b.yes - a.yes || a.candidateId - b.candidateId);
    for (const i of g.interviews) {
      i.noShow = i.total <= NO_SHOW_THRESHOLD;
    }
    g.interviews.sort((a, b) => b.total - a.total || a.candidateId - b.candidateId);
  }
  return { classId, groups: sorted };
}

const RATING_COLUMNS = {
  group_id: true,
  candidate_id: true,
  question1: true,
  question2: true,
  question3: true,
  question4: true,
} as const;

export function createDebriefRepository(db: DbClient): DebriefRepository {
  return {
    forClass: async (classId) => {
      const [students, votes, ratings, curveballs, offers] = await Promise.all([
        db.users.findMany({
          where: { class: classId, affiliation: 'student' },
          select: { group_id: true },
        }),
        db.resume.findMany({
          where: { class: classId },
          select: { group_id: true, resume_number: true, vote: true },
        }),
        db.interviewPage.findMany({ where: { class: classId }, select: RATING_COLUMNS }),
        db.interviewPopup.findMany({ where: { class: classId }, select: RATING_COLUMNS }),
        db.offers.findMany({
          where: { class_id: classId },
          select: { group_id: true, candidate_id: true, status: true },
        }),
      ]);

      const ids = [
        ...new Set([
          ...votes.map((v) => v.resume_number),
          ...ratings.map((r) => r.candidate_id),
          ...offers.map((o) => o.candidate_id),
        ]),
      ];
      // A candidate's name is on Candidates when one was set up, otherwise the
      // resume's title is the best label there is.
      const [candidates, pdfs] = await Promise.all([
        db.candidates.findMany({
          where: { resume_id: { in: ids } },
          select: { resume_id: true, f_name: true, l_name: true },
        }),
        db.resume_pdfs.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } }),
      ]);
      const names = new Map<number, string>(pdfs.map((p) => [p.id, p.title]));
      for (const c of candidates) {
        names.set(c.resume_id, `${c.f_name} ${c.l_name}`.trim());
      }

      return summarizeDebrief(classId, { students, votes, ratings, curveballs, offers, names });
    },
  };
}
