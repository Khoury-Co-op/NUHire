import { describe, expect, it } from 'vitest';
import type { Pool } from 'mysql2';
import type { Response } from 'express';
import { GroupController } from '../src/controller/group.controller';
import { summarizeBarrier, RES_REVIEW_BARRIER_STEP } from '../src/config/socket';
import type { AuthRequest } from '../src/models/AuthRequest';

// dbNow()'s shape: a TIMESTAMP literal in UTC with whole seconds.
const DB_NOW = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

// A student moved into a group kept the present_at from their old one. It
// predated the new group's release, so the barrier counted them as there all
// along: it read closed for a group already through it, and the moved student
// was never offered the catch-up.

const at = (minute: number) => new Date(Date.UTC(2026, 9, 1, 10, minute));

// `existingClass` is the class the add-student existence check finds the
// student in. Every other read comes back empty, and every write succeeds.
function fakeDb(existingClass?: number) {
  const calls: string[] = [];
  const params: unknown[][] = [];
  const db = {
    promise: () => ({
      query: async (sql: string, values: unknown[]) => {
        calls.push(sql);
        params.push(values);
        if (existingClass !== undefined && sql.startsWith('SELECT * FROM Users WHERE email')) {
          return [[{ class: existingClass }]];
        }
        return [sql.startsWith('SELECT') ? [] : { affectedRows: 1 }];
      },
    }),
  } as unknown as Pool;
  // The handler's own write, wherever it falls among the reads around it.
  const write = (pattern: RegExp) => calls.findIndex((sql) => pattern.test(sql));
  return { db, calls, params, write };
}

const io = { to: () => ({ emit: () => {} }), fetchSockets: async () => [] };
const res = { status: () => res, json: () => res } as unknown as Response;

describe('moving a student re-stamps present_at', () => {
  it('on reassign', async () => {
    const { db, calls, params, write } = fakeDb();
    const body = { email: 's@x.edu', new_group_id: 2, class_id: 42 };
    await new GroupController(db, io).reassignStudent({ body } as AuthRequest, res);
    const update = write(/^UPDATE Users SET group_id = \?/);
    expect(update).toBeGreaterThanOrEqual(0);
    // Restamped only if already present: a student who never showed up is still absent.
    expect(calls[update]).toMatch(/present_at = IF\(present_at IS NULL, NULL, \?\)/);
    // The new stamp is the API's time, in the placeholder after group_id.
    expect(params[update]).toEqual([2, expect.stringMatching(DB_NOW), 's@x.edu', 42]);
  });

  it('on adding an existing student to a new class', async () => {
    // The existence check returns a row from another class.
    const { db, calls, params, write } = fakeDb(7);
    const body = { email: 's@x.edu', class_id: 42, group_id: 2 };
    await new GroupController(db, io).addStudent({ body } as AuthRequest, res);
    const update = write(/^UPDATE Users SET class = \?/);
    expect(update).toBeGreaterThanOrEqual(0);
    expect(calls[update]).toMatch(/SET class = \?, group_id = \?, present_at = IF/);
    expect(params[update]).toEqual([42, 2, expect.stringMatching(DB_NOW), 's@x.edu']);
  });

  it('is what keeps the new group released', () => {
    // The group finished by :07. Student 10 moves in at :20.
    const completions = [
      { student_id: 8, completed_at: at(5) },
      { student_id: 9, completed_at: at(7) },
    ];
    const group = (movedStamp: number) => [
      { id: 8, email: 'a', present_at: at(0) },
      { id: 9, email: 'b', present_at: at(0) },
      { id: 10, email: 'c', present_at: at(movedStamp) },
    ];
    // Old stamp from :01: read as present all along, so the group looks unfinished.
    expect(summarizeBarrier(RES_REVIEW_BARRIER_STEP, group(1), completions).released).toBe(false);
    // Re-stamped on the move: a late arrival, and the group stays through.
    expect(summarizeBarrier(RES_REVIEW_BARRIER_STEP, group(20), completions).released).toBe(true);
  });
});
