import { DbClient } from '../config/database';
import { Prisma } from '../generated/prisma/client';
import { ClassSession, SessionMode } from '../models/ClassSession';

export interface SessionRepository {
  /** The new live session, or null if the class already has one. */
  start(classId: number, mode: SessionMode): Promise<ClassSession | null>;
  /** True if a live session was ended, false if the class had none. */
  end(classId: number): Promise<boolean>;
  /** The class's live session, or null. */
  findLive(classId: number): Promise<ClassSession | null>;
  /** Every session the class has had, newest first. */
  list(classId: number): Promise<ClassSession[]>;
  /** The class's newest session, live or ended, or null if it has had none. */
  findLatest(classId: number): Promise<ClassSession | null>;
  /** Lets students see the session's results. False if the class has no such session. */
  releaseResults(classId: number, sessionId: number): Promise<boolean>;
}

const SELECTED = {
  id: true,
  class_id: true,
  status: true,
  mode: true,
  started_at: true,
  ended_at: true,
  results_released_at: true,
} as const;

const NEWEST_FIRST: Prisma.Class_SessionsOrderByWithRelationInput[] = [
  { started_at: 'desc' },
  { id: 'desc' },
];

type SessionRow = Prisma.Class_SessionsGetPayload<{ select: typeof SELECTED }>;

function toSession(row: SessionRow): ClassSession {
  return {
    id: row.id,
    classId: row.class_id,
    status: row.status,
    mode: row.mode,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    resultsReleasedAt: row.results_released_at,
  };
}

// P2002 is a unique-key violation. The only unique key besides the primary key
// is the one that allows a single live session per class.
function isAlreadyLive(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

export function createSessionRepository(db: DbClient): SessionRepository {
  return {
    // Not wrapped in withUniqueRetry: a duplicate here is the answer, not a race
    // to retry.
    start: async (classId, mode) => {
      try {
        const row = await db.class_Sessions.create({
          data: { class_id: classId, status: 'live', mode, started_at: new Date() },
          select: SELECTED,
        });
        return toSession(row);
      } catch (err) {
        if (isAlreadyLive(err)) return null;
        throw err;
      }
    },

    end: async (classId) => {
      const { count } = await db.class_Sessions.updateMany({
        where: { class_id: classId, status: 'live' },
        data: { status: 'ended', ended_at: new Date() },
      });
      return count > 0;
    },

    findLive: async (classId) => {
      const row = await db.class_Sessions.findFirst({
        where: { class_id: classId, status: 'live' },
        select: SELECTED,
      });
      return row ? toSession(row) : null;
    },

    list: async (classId) => {
      const rows = await db.class_Sessions.findMany({
        where: { class_id: classId },
        orderBy: NEWEST_FIRST,
        select: SELECTED,
      });
      return rows.map(toSession);
    },

    findLatest: async (classId) => {
      const row = await db.class_Sessions.findFirst({
        where: { class_id: classId },
        orderBy: NEWEST_FIRST,
        select: SELECTED,
      });
      return row ? toSession(row) : null;
    },

    // The class is in the where clause so a professor cannot release another
    // class's session by its id.
    releaseResults: async (classId, sessionId) => {
      const { count } = await db.class_Sessions.updateMany({
        where: { id: sessionId, class_id: classId },
        data: { results_released_at: new Date() },
      });
      return count > 0;
    },
  };
}
