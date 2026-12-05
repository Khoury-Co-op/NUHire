// src/config/groupVoteState.ts
//
// Reading a group's votes from MySQL: the rounds, the ballots, who counts, and
// the vote as a group page or the professor's view shows it. Nothing here
// writes or emits; config/groupVote.ts does that.

import { Pool, RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { dbNow } from './database';
import { presentMembers } from './socket';
import {
  countedBallots,
  isVoteError,
  secondsLeft,
  tallyRound,
  voteResult,
  votedCount,
} from './votes';
import {
  MyVote,
  VOTE_KINDS,
  VoteBallot,
  VoteError,
  VoteKind,
  VoteRound,
  VoteState,
} from '../models/Vote';

// The pool's promise wrapper and a checked-out connection both answer this.
type Queryable = Pick<PoolConnection, 'query'>;

export function isVoteKind(kind: unknown): kind is VoteKind {
  return typeof kind === 'string' && (VOTE_KINDS as readonly string[]).includes(kind);
}

// Times come back as dbNow()-shaped strings so they compare with dbNow()
// directly; mysql2 would otherwise read them as the API host's local time.
const ROUND_COLUMNS = `id, class, group_id, kind, attempt, round, options, status, winners, tied,
  decided_by, DATE_FORMAT(deadline_at, '%Y-%m-%d %H:%i:%s') AS deadline_at`;

// mysql2 parses JSON columns, but a driver setting or a test can hand over the text.
function ids(value: unknown): number[] {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  return Array.isArray(parsed) ? parsed.map(Number) : [];
}

function toRound(row: RowDataPacket): VoteRound {
  return {
    id: row.id,
    classId: row.class,
    groupId: row.group_id,
    kind: row.kind,
    attempt: row.attempt,
    round: row.round,
    options: ids(row.options),
    status: row.status,
    winners: ids(row.winners),
    tied: ids(row.tied),
    decidedBy: row.decided_by ?? null,
    deadlineAt: row.deadline_at ?? null,
  };
}

// The rounds of one vote's latest attempt for one group, oldest first. The
// last is current. `lock` takes every attempt's rows FOR UPDATE, so a ballot,
// an evaluation and a professor decision on the same vote run one at a time.
export async function loadRounds(
  q: Queryable,
  classId: number,
  groupId: number,
  kind: VoteKind,
  lock = false
): Promise<VoteRound[]> {
  const [rows] = await q.query<RowDataPacket[]>(
    `SELECT ${ROUND_COLUMNS} FROM Group_Vote_Round
      WHERE class = ? AND group_id = ? AND kind = ?
      ORDER BY attempt, round${lock ? ' FOR UPDATE' : ''}`,
    [classId, groupId, kind]
  );
  const rounds = rows.map(toRound);
  const latest = rounds[rounds.length - 1]?.attempt;
  return rounds.filter((r) => r.attempt === latest);
}

// Whether the professor rejected the offer this final pick made, which is what
// starts the next attempt.
export async function offerRejected(
  db: Pool,
  classId: number,
  groupId: number,
  rounds: VoteRound[]
): Promise<boolean> {
  const current = rounds[rounds.length - 1];
  if (current?.kind !== 'final_pick' || current.status !== 'decided') return false;
  const [rows] = await db
    .promise()
    .query<RowDataPacket[]>(
      'SELECT candidate_id, status FROM Offers WHERE group_id = ? AND class_id = ?',
      [groupId, classId]
    );
  return rows[0]?.status === 'rejected' && Number(rows[0].candidate_id) === current.winners[0];
}

export async function loadBallots(q: Queryable, roundId: number): Promise<VoteBallot[]> {
  const [rows] = await q.query<(RowDataPacket & VoteBallot)[]>(
    'SELECT student_id, resume_id, vote FROM Group_Vote_Ballot WHERE round_id = ?',
    [roundId]
  );
  return rows;
}

export async function presentIds(db: Pool, classId: number, groupId: number): Promise<number[]> {
  return (await presentMembers(db, classId, groupId)).map((member) => member.id);
}

// What round 1 is a vote between.
//
// resume_review: every resume uploaded for the class, the same list the review
// pages show. final_pick: the group's decidedShortlist, less every candidate an
// earlier attempt already offered the job to.
export async function firstRoundOptions(
  db: Pool,
  classId: number,
  groupId: number,
  kind: VoteKind
): Promise<number[] | VoteError> {
  if (kind === 'resume_review') {
    const [rows] = await db
      .promise()
      .query<RowDataPacket[]>('SELECT id FROM Resume_pdfs WHERE class_id = ? ORDER BY id', [
        classId,
      ]);
    if (rows.length === 0) {
      return { status: 409, error: 'No resumes have been uploaded for this class yet' };
    }
    return rows.map((row) => Number(row.id));
  }

  const shortlist = await decidedShortlist(db, classId, groupId);
  if (isVoteError(shortlist)) return shortlist;
  if (shortlist.length === 0) {
    return { status: 409, error: 'Your group has no shortlisted candidates to choose from' };
  }
  const [decided] = await db.promise().query<RowDataPacket[]>(
    `SELECT winners FROM Group_Vote_Round
      WHERE class = ? AND group_id = ? AND kind = 'final_pick' AND status = 'decided'`,
    [classId, groupId]
  );
  const offered = new Set(decided.flatMap((row) => ids(row.winners)));
  const left = shortlist.filter((id) => !offered.has(id));
  if (left.length === 0) {
    return { status: 409, error: 'Every shortlisted candidate has turned down your offer' };
  }
  return left;
}

// How many candidates a group interviews when no resume vote decided them.
const SHORTLIST_SIZE = 4;

// The resumes a group shortlisted: the ones its interviews and its final pick
// are between. What its resume vote decided, or, for a group that never held
// one, the four resumes its members voted yes on most in their own reviews.
// Every resume in the class is ranked, not only the ones someone said yes to,
// so a group that turned down almost everything still has four to interview,
// and a tie goes to the lower id so every member sees the same four.
export async function decidedShortlist(
  db: Pool,
  classId: number,
  groupId: number
): Promise<number[] | VoteError> {
  const review = await loadRounds(db.promise(), classId, groupId, 'resume_review');
  if (review.length > 0) {
    const decided = voteResult('resume_review', review);
    if (decided === null) {
      return { status: 409, error: 'Your group has not finished voting on resumes' };
    }
    return decided;
  }
  const [rows] = await db.promise().query<RowDataPacket[]>(
    `SELECT p.id
       FROM Resume_pdfs p
       LEFT JOIN Resume r
         ON r.resume_number = p.id AND r.group_id = ? AND r.class = ? AND r.vote = 'yes'
      WHERE p.class_id = ?
      GROUP BY p.id
      ORDER BY COUNT(r.id) DESC, p.id
      LIMIT ?`,
    [groupId, classId, classId, SHORTLIST_SIZE]
  );
  return rows.map((row) => Number(row.id));
}

// The vote as the group page shows it.
export async function voteState(
  db: Pool,
  classId: number,
  groupId: number,
  kind: VoteKind
): Promise<VoteState> {
  const rounds = await loadRounds(db.promise(), classId, groupId, kind);
  const present = await presentIds(db, classId, groupId);
  const current = rounds[rounds.length - 1];
  const base = { classId, groupId, kind, presentCount: present.length };

  if (!current) {
    return {
      ...base,
      attempt: null,
      round: null,
      status: null,
      options: [],
      votedCount: 0,
      secondsLeft: null,
      tied: [],
      decidedBy: null,
      result: null,
      tally: null,
    };
  }

  const ballots = await loadBallots(db.promise(), current.id);
  const open = current.status === 'open';
  return {
    ...base,
    attempt: current.attempt,
    round: current.round,
    status: current.status,
    options: current.options,
    votedCount: votedCount(kind, current.options, present, ballots),
    secondsLeft: open ? secondsLeft(current.deadlineAt, dbNow()) : null,
    tied: current.status === 'escalated' ? current.tied : [],
    decidedBy: current.decidedBy,
    result: voteResult(kind, rounds),
    tally: open
      ? null
      : tallyRound(current.options, countedBallots(current.options, present, ballots)),
  };
}

// The caller's own ballot on the current round, for their own poll only.
export async function myVotes(
  db: Pool,
  classId: number,
  groupId: number,
  kind: VoteKind,
  studentId: number
): Promise<MyVote[]> {
  const [rows] = await db.promise().query<RowDataPacket[]>(
    `SELECT b.resume_id, b.vote
       FROM Group_Vote_Ballot b
       JOIN Group_Vote_Round r ON r.id = b.round_id
      WHERE r.class = ? AND r.group_id = ? AND r.kind = ? AND b.student_id = ?
        AND r.id = (SELECT id FROM Group_Vote_Round
                     WHERE class = ? AND group_id = ? AND kind = ?
                     ORDER BY attempt DESC, round DESC LIMIT 1)`,
    [classId, groupId, kind, studentId, classId, groupId, kind]
  );
  return rows.map((row) => ({ resumeId: Number(row.resume_id), vote: row.vote }));
}

// Each group's current round of each vote in a class, for the professor's view
// of who is waiting on them. The non-socket way to find an escalation.
export async function classVotes(db: Pool, classId: number): Promise<VoteRound[]> {
  const [rows] = await db
    .promise()
    .query<RowDataPacket[]>(
      `SELECT ${ROUND_COLUMNS} FROM Group_Vote_Round WHERE class = ? ORDER BY group_id, kind, attempt, round`,
      [classId]
    );
  const current = new Map<string, VoteRound>();
  for (const round of rows.map(toRound)) current.set(`${round.groupId}:${round.kind}`, round);
  return [...current.values()];
}
