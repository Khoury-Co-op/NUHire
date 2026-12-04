// src/config/groupVote.ts
//
// A group's votes, written to MySQL. config/votes.ts decides what a set of
// ballots means; config/groupVoteState.ts reads the rows; this file applies
// what votes.ts decides and tells the group. Every outcome is re-derived from
// the tables on each ballot, poll and room join, so nothing here is lost when
// the API restarts mid-vote (AGENTS.md rule 2).

import { Pool, ResultSetHeader, RowDataPacket } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { Server as SocketIOServer } from 'socket.io';
import { dbNow } from './database';
import {
  firstRoundOptions,
  isVoteKind,
  loadBallots,
  loadRounds,
  offerRejected,
  presentIds,
  voteState,
} from './groupVoteState';
import { announceGroupOffer, emitToClassModerators } from './socket';
import {
  decideRound,
  isExpired,
  isVoteError,
  professorPick,
  readBallot,
  REVOTE_SECONDS,
} from './votes';
import { UPSERT_GROUP_OFFER_SQL } from '../controller/offer.controller';
import { VOTE_KINDS, VoteChange, VoteError, VoteKind, VoteRound } from '../models/Vote';

const roomOf = (classId: number, groupId: number) => `group_${groupId}_class_${classId}`;

// The vote's rounds, opening round 1 if nobody has yet, or the next attempt
// at a final pick whose offer the professor rejected.
export async function ensureRound(
  io: SocketIOServer,
  db: Pool,
  classId: number,
  groupId: number,
  kind: VoteKind
): Promise<VoteRound[] | VoteError> {
  const existing = await loadRounds(db.promise(), classId, groupId, kind);
  if (existing.length > 0 && !(await offerRejected(db, classId, groupId, existing))) {
    return existing;
  }
  return openAttempt(io, db, classId, groupId, kind, (existing[0]?.attempt ?? 0) + 1);
}

// Straight after the professor rejects a group's offer, so the group sees its
// next final pick open without waiting for a poll. A group that never voted
// made its offer another way and is left alone.
export async function reopenFinalPick(
  io: SocketIOServer,
  db: Pool,
  classId: number,
  groupId: number
): Promise<void> {
  const existing = await loadRounds(db.promise(), classId, groupId, 'final_pick');
  if (existing.length === 0 || !(await offerRejected(db, classId, groupId, existing))) return;
  // A refusal here means every candidate has been offered; the group was
  // already told of the rejection and its poll shows the refusal.
  await openAttempt(io, db, classId, groupId, 'final_pick', existing[0].attempt + 1);
}

// Open round 1 of an attempt. The unique key on (class, group_id, kind,
// attempt, round) means two members arriving at once open one round between
// them, and only the one whose insert landed announces it.
async function openAttempt(
  io: SocketIOServer,
  db: Pool,
  classId: number,
  groupId: number,
  kind: VoteKind,
  attempt: number
): Promise<VoteRound[] | VoteError> {
  const options = await firstRoundOptions(db, classId, groupId, kind);
  if (isVoteError(options)) return options;

  const [result] = await db.promise().query<ResultSetHeader>(
    `INSERT IGNORE INTO Group_Vote_Round
       (class, group_id, kind, attempt, round, options, status, opened_at)
     VALUES (?, ?, ?, ?, 1, ?, 'open', ?)`,
    [classId, groupId, kind, attempt, JSON.stringify(options), dbNow()]
  );
  if (result.affectedRows === 1) {
    await broadcastVote(io, db, classId, groupId, kind, 'opened');
  }
  return loadRounds(db.promise(), classId, groupId, kind);
}

// Tell the whole group, through its room, what the vote looks like now.
export async function broadcastVote(
  io: SocketIOServer,
  db: Pool,
  classId: number,
  groupId: number,
  kind: VoteKind,
  change: VoteChange
): Promise<void> {
  const state = await voteState(db, classId, groupId, kind);
  io.to(roomOf(classId, groupId)).emit('groupVoteUpdated', { ...state, change });
}

// A nudge so a revote nobody touches still escalates on time. Only a trigger:
// the deadline itself is in Group_Vote_Round, and after a restart the next
// ballot, poll or room join finds it passed and escalates the same way.
function scheduleDeadlineCheck(
  io: SocketIOServer,
  db: Pool,
  classId: number,
  groupId: number,
  kind: VoteKind
): void {
  const timer = setTimeout(
    () => {
      evaluateVote(io, db, classId, groupId, kind).catch((err) => {
        console.error(`Could not close the revote for group ${groupId} in ${classId}:`, err);
      });
    },
    (REVOTE_SECONDS + 1) * 1000
  );
  timer.unref?.();
}

// Run a write against a checked-out connection inside a transaction (AGENTS.md
// rule 6), and always hand the connection back.
async function inTransaction<T>(db: Pool, work: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await db.promise().getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// Move the vote on if its current round can be settled: everyone present has
// voted, or the revote's deadline has passed. Safe to call as often as anyone
// likes; most calls find an open round still waiting and write nothing.
export async function evaluateVote(
  io: SocketIOServer,
  db: Pool,
  classId: number,
  groupId: number,
  kind: VoteKind
): Promise<VoteChange | null> {
  // A cheap look first, so a room join on a decided vote never takes a lock.
  const peek = await loadRounds(db.promise(), classId, groupId, kind);
  if (peek[peek.length - 1]?.status !== 'open') return null;

  const present = await presentIds(db, classId, groupId);
  const outcome = await inTransaction(db, async (conn) => {
    const rounds = await loadRounds(conn, classId, groupId, kind, true);
    const current = rounds[rounds.length - 1];
    if (current?.status !== 'open') return null;

    const now = dbNow();
    const transition = decideRound({
      kind,
      round: current.round,
      options: current.options,
      presentIds: present,
      ballots: await loadBallots(conn, current.id),
      deadlineAt: current.deadlineAt,
      now,
    });
    if (transition.action === 'wait') return null;

    if (transition.action === 'decide') {
      await conn.query(
        `UPDATE Group_Vote_Round
            SET status = 'decided', winners = ?, decided_by = 'majority', closed_at = ?
          WHERE id = ?`,
        [JSON.stringify(transition.winners), now, current.id]
      );
      if (kind === 'final_pick') {
        await conn.query(UPSERT_GROUP_OFFER_SQL, [groupId, classId, transition.winners[0]]);
      }
      return { change: 'decided' as const, winners: transition.winners, tied: [] };
    }

    const status = transition.action === 'revote' ? 'tied' : 'escalated';
    await conn.query(
      `UPDATE Group_Vote_Round SET status = ?, winners = ?, tied = ?, closed_at = ? WHERE id = ?`,
      [status, JSON.stringify(transition.winners), JSON.stringify(transition.tied), now, current.id]
    );
    if (transition.action === 'escalate') {
      return { change: 'escalated' as const, winners: transition.winners, tied: transition.tied };
    }

    await conn.query(
      `INSERT IGNORE INTO Group_Vote_Round
         (class, group_id, kind, attempt, round, options, status, opened_at, deadline_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      [
        classId,
        groupId,
        kind,
        current.attempt,
        current.round + 1,
        JSON.stringify(transition.tied),
        now,
        dbNow(new Date(Date.now() + REVOTE_SECONDS * 1000)),
      ]
    );
    return { change: 'revote' as const, winners: transition.winners, tied: transition.tied };
  });

  if (!outcome) return null;

  await broadcastVote(io, db, classId, groupId, kind, outcome.change);
  if (outcome.change === 'revote') {
    scheduleDeadlineCheck(io, db, classId, groupId, kind);
  } else if (outcome.change === 'escalated') {
    emitToClassModerators(io, db, classId, 'groupVoteEscalated', {
      classId,
      groupId,
      kind,
      tied: outcome.tied,
      winners: outcome.winners,
    });
  } else if (kind === 'final_pick') {
    await announceGroupOffer(io, db, classId, groupId, outcome.winners[0]);
  }
  return outcome.change;
}

// Both votes, for a room join: a reconnected student may be the first to see
// that a revote ran out while the API was down.
export async function reevaluateVotes(
  io: SocketIOServer,
  db: Pool,
  classId: number,
  groupId: number
): Promise<void> {
  for (const kind of VOTE_KINDS) {
    await evaluateVote(io, db, classId, groupId, kind);
  }
}

// Record a student's ballot on their own group's current round, then see
// whether it settles the round. The student is whoever is logged in; the input
// only says what they voted.
export async function castBallot(
  io: SocketIOServer,
  db: Pool,
  student: { id: number; classId: number; groupId: number },
  kind: unknown,
  input: unknown
): Promise<VoteError | null> {
  if (!isVoteKind(kind)) return { status: 400, error: 'Unknown vote' };
  const { id, classId, groupId } = student;

  const rounds = await ensureRound(io, db, classId, groupId, kind);
  if (isVoteError(rounds)) return rounds;
  const current = rounds[rounds.length - 1];

  if (current.status === 'open' && isExpired(current.deadlineAt, dbNow())) {
    await evaluateVote(io, db, classId, groupId, kind);
    return { status: 409, error: 'Time is up on this revote; your professor will decide' };
  }

  const votes = readBallot(kind, current.options, input);
  if (isVoteError(votes)) return votes;

  const refusal = await inTransaction(db, async (conn): Promise<VoteError | null> => {
    // Re-read under the lock: the round may have closed since the look above,
    // and a ballot landing on a closed round would change nothing but confuse
    // the count shown afterwards.
    const [locked] = await conn.query<RowDataPacket[]>(
      'SELECT status FROM Group_Vote_Round WHERE id = ? AND class = ? AND group_id = ? FOR UPDATE',
      [current.id, classId, groupId]
    );
    if (locked[0]?.status !== 'open') return { status: 409, error: 'This vote is closed' };

    // One pick per student in final_pick, so a changed pick replaces the old one.
    if (kind === 'final_pick') {
      await conn.query('DELETE FROM Group_Vote_Ballot WHERE round_id = ? AND student_id = ?', [
        current.id,
        id,
      ]);
    }
    const now = dbNow();
    await conn.query(
      `INSERT INTO Group_Vote_Ballot (round_id, student_id, resume_id, vote, voted_at)
       VALUES ${votes.map(() => '(?, ?, ?, ?, ?)').join(', ')}
       ON DUPLICATE KEY UPDATE vote = VALUES(vote), voted_at = VALUES(voted_at)`,
      votes.flatMap((v) => [current.id, id, v.resumeId, v.vote, now])
    );
    return null;
  });
  if (refusal) return refusal;

  const change = await evaluateVote(io, db, classId, groupId, kind);
  if (!change) await broadcastVote(io, db, classId, groupId, kind, 'ballot');
  return null;
}

// The professor settles a group's vote: the tiebreak on an escalated round, or
// the override on one still open. A decided final pick becomes the offer.
export async function professorDecide(
  io: SocketIOServer,
  db: Pool,
  decision: { classId: number; groupId: number; kind: unknown; winners: unknown }
): Promise<VoteError | null> {
  const { classId, groupId, kind, winners } = decision;
  if (!isVoteKind(kind)) return { status: 400, error: 'Unknown vote' };
  if (!Number.isInteger(classId) || !Number.isInteger(groupId)) {
    return { status: 400, error: 'class and group are required' };
  }

  const outcome = await inTransaction(db, async (conn) => {
    const rounds = await loadRounds(conn, classId, groupId, kind, true);
    const current = rounds[rounds.length - 1];
    if (!current) {
      return { status: 404, error: 'This group has not started that vote' } as VoteError;
    }
    const pick = professorPick(kind, current, winners);
    if (isVoteError(pick)) return pick;

    await conn.query(
      `UPDATE Group_Vote_Round
          SET status = 'decided', winners = ?, decided_by = 'professor', closed_at = ?
        WHERE id = ?`,
      [JSON.stringify(pick.winners), dbNow(), current.id]
    );
    if (kind === 'final_pick') {
      await conn.query(UPSERT_GROUP_OFFER_SQL, [groupId, classId, pick.winners[0]]);
    }
    return pick;
  });
  if (isVoteError(outcome)) return outcome;

  await broadcastVote(io, db, classId, groupId, kind, 'professor_decided');
  // Every teacher of the class clears the escalation, not only the one who chose.
  emitToClassModerators(io, db, classId, 'groupVoteResolved', {
    classId,
    groupId,
    kind,
    winners: outcome.winners,
  });
  if (kind === 'final_pick') {
    await announceGroupOffer(io, db, classId, groupId, outcome.winners[0]);
  }
  return null;
}
