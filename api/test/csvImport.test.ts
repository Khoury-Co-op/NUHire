import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { CSVController } from '../src/controller/csv.controller';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { UsersRepository } from '../src/repository/users.repository';

// A professor's roster import: each row puts one student in a group, and the
// reply sorts the rows into successful, failed and skipped, in file order.

function fakeUsers(assignToGroup: UsersRepository['assignToGroup'] = async () => 'inserted') {
  return {
    findByEmail: vi.fn(),
    findById: vi.fn(),
    createFromLogin: vi.fn(),
    assignToGroup: vi.fn(assignToGroup),
  } as unknown as UsersRepository & { assignToGroup: ReturnType<typeof vi.fn> };
}

function fakeIo() {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  return { io: { to } as unknown as SocketIOServer, to, emit };
}

function fakeRes() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

async function importRoster(body: object, users = fakeUsers(), io = fakeIo()) {
  const res = fakeRes();
  await new CSVController(users, io.io).importCSV({ body } as unknown as AuthRequest, res);
  return { res, users, io };
}

describe('importCSV', () => {
  it('assigns each row to its group in the class, and reports them in file order', async () => {
    const users = fakeUsers(async (email) => (email === 'b@x.edu' ? 'updated' : 'inserted'));
    const { res, io } = await importRoster(
      {
        class_id: '9001',
        assignments: [
          { email: 'a@x.edu', group_id: 1 },
          { email: 'b@x.edu', group_id: '2' },
        ],
      },
      users
    );

    expect(users.assignToGroup).toHaveBeenCalledWith('a@x.edu', { groupId: 1, classId: 9001 });
    expect(users.assignToGroup).toHaveBeenCalledWith('b@x.edu', { groupId: 2, classId: 9001 });
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        class_id: '9001',
        total_assignments: 2,
        successful: 2,
        failed: 0,
        skipped: 0,
        results: {
          successful: [
            { email: 'a@x.edu', group_id: 1, action: 'inserted' },
            { email: 'b@x.edu', group_id: '2', action: 'updated' },
          ],
          failed: [],
          skipped: [],
        },
      })
    );
    expect(io.to).toHaveBeenCalledWith('class_9001');
    expect(io.emit).toHaveBeenCalledWith(
      'csvGroupsImported',
      expect.objectContaining({ successful_count: 2, total_processed: 2 })
    );
  });

  it('skips rows with no email or group, and fails rows that are not an email and a group', async () => {
    const { res, users } = await importRoster({
      class_id: 9001,
      assignments: [
        { email: 'a@x.edu', group_id: 0 },
        { group_id: 1 },
        { email: 'b@x.edu', group_id: 'abc' },
        { email: 42, group_id: 1 },
      ],
    });

    expect(users.assignToGroup).not.toHaveBeenCalled();
    const { results } = res.json.mock.calls[0][0];
    expect(results.skipped).toEqual([
      { skipped: true, email: 'a@x.edu', reason: 'Missing email or group_id' },
      { skipped: true, email: undefined, reason: 'Missing email or group_id' },
    ]);
    expect(results.failed).toEqual([
      { email: 'b@x.edu', error: 'Failed to assign this student' },
      { email: 42, error: 'Failed to assign this student' },
    ]);
  });

  it('fails a row the database refuses with a fixed message, and tells nobody', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const users = fakeUsers(async () => {
      throw new Error("Unknown column 'Users.class'");
    });
    const { res, io } = await importRoster(
      { class_id: 9001, assignments: [{ email: 'a@x.edu', group_id: 1 }] },
      users
    );

    expect(res.json.mock.calls[0][0].results.failed).toEqual([
      { email: 'a@x.edu', error: 'Failed to assign this student' },
    ]);
    expect(io.emit).not.toHaveBeenCalled();
  });

  it.each([
    [
      { assignments: [{ email: 'a@x.edu', group_id: 1 }] },
      'class_id and assignments array are required',
    ],
    [{ class_id: 9001, assignments: 'x' }, 'class_id and assignments array are required'],
    [{ class_id: 9001, assignments: [] }, 'assignments array cannot be empty'],
    [
      { class_id: 'abc', assignments: [{ email: 'a@x.edu', group_id: 1 }] },
      'class_id must be a class number',
    ],
    [
      { class_id: '1.5', assignments: [{ email: 'a@x.edu', group_id: 1 }] },
      'class_id must be a class number',
    ],
  ])('answers 400 for %j', async (body, error) => {
    const { res, users } = await importRoster(body);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error });
    expect(users.assignToGroup).not.toHaveBeenCalled();
  });
});
