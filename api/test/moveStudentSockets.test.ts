import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'mysql2';
import type { Response } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { GroupController } from '../src/controller/group.controller';
import { moveStudentSockets, moveStudentSocketsToClass } from '../src/config/socket';
import type { AuthRequest } from '../src/models/AuthRequest';

// A student moved mid-class kept their socket in the old group's room, so they
// heard the old group's events and none of the new one's until they reloaded
// (OAS-407). The move now carries their open sockets across and tells them.

type Log = string[];
type FakeUser = { email: string; affiliation: string; class: number; group_id?: number };

function fakeSocket(log: Log, name: string, user: FakeUser) {
  return {
    data: { user },
    join: (room: string) => log.push(`${name} join ${room}`),
    leave: (room: string) => log.push(`${name} leave ${room}`),
    emit: (event: string, payload: unknown) =>
      log.push(`${name} emit ${event} ${JSON.stringify(payload)}`),
  };
}

function fakeIo(log: Log, sockets: ReturnType<typeof fakeSocket>[]) {
  return {
    fetchSockets: async () => sockets,
    to: (room: string) => ({
      emit: (event: string) => log.push(`room ${room} emit ${event}`),
    }),
  } as unknown as SocketIOServer;
}

const ada = (group = 2): FakeUser => ({
  email: 'ada@x.edu',
  affiliation: 'student',
  class: 9001,
  group_id: group,
});

describe('moveStudentSockets', () => {
  it("moves each of the student's sockets to the new room and tells them", async () => {
    const log: Log = [];
    const tab1 = fakeSocket(log, 'tab1', ada());
    const tab2 = fakeSocket(log, 'tab2', ada());
    const io = fakeIo(log, [tab1, tab2]);

    await moveStudentSockets(io, { email: 'ada@x.edu', classId: 9001, from: 2, to: 5 });

    for (const tab of ['tab1', 'tab2']) {
      expect(log).toEqual(
        expect.arrayContaining([
          `${tab} leave group_2_class_9001`,
          `${tab} leave 2`,
          `${tab} join group_5_class_9001`,
          `${tab} emit groupChanged {"groupId":5,"classId":9001}`,
        ])
      );
    }
    // The room check reads this, so the page's own join to group 5 is allowed.
    expect(tab1.data.user.group_id).toBe(5);
    expect(tab2.data.user.group_id).toBe(5);
  });

  it('leaves every other socket alone', async () => {
    const log: Log = [];
    const teammate = fakeSocket(log, 'teammate', { ...ada(), email: 'bob@x.edu' });
    const otherClass = fakeSocket(log, 'otherClass', { ...ada(), class: 1234 });
    const teacher = fakeSocket(log, 'teacher', {
      email: 'prof@x.edu',
      affiliation: 'admin',
      class: 9001,
    });
    const io = fakeIo(log, [teammate, otherClass, teacher]);

    await moveStudentSockets(io, { email: 'ada@x.edu', classId: 9001, from: 2, to: 5 });

    expect(log).toEqual([]);
    expect(teammate.data.user.group_id).toBe(2);
    expect(otherClass.data.user.group_id).toBe(2);
  });

  it('only joins when the student had no group to leave', async () => {
    const log: Log = [];
    const tab = fakeSocket(log, 'tab', { ...ada(), group_id: undefined });

    await moveStudentSockets(fakeIo(log, [tab]), {
      email: 'ada@x.edu',
      classId: 9001,
      from: undefined,
      to: 5,
    });

    expect(log).toEqual([
      'tab join group_5_class_9001',
      'tab emit groupChanged {"groupId":5,"classId":9001}',
    ]);
  });

  it('does not throw when the sockets cannot be listed', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const io = {
      fetchSockets: async () => {
        throw new Error('adapter down');
      },
    } as unknown as SocketIOServer;

    await expect(
      moveStudentSockets(io, { email: 'ada@x.edu', classId: 9001, from: 2, to: 5 })
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

// A student who joins another class with a code (OAS-408) kept their socket in
// the old group's room, and the room check still read their old class, so the
// dashboard's join to the new class was refused until a reload.
describe('moveStudentSocketsToClass', () => {
  it("takes the student's sockets out of the old class and into the new one, ungrouped", async () => {
    const log: Log = [];
    const tab1 = fakeSocket(log, 'tab1', ada());
    const tab2 = fakeSocket(log, 'tab2', ada());

    await moveStudentSocketsToClass(fakeIo(log, [tab1, tab2]), {
      email: 'ada@x.edu',
      from: { classId: 9001, groupId: 2 },
      to: 1234,
    });

    for (const tab of ['tab1', 'tab2']) {
      expect(log).toEqual(
        expect.arrayContaining([
          `${tab} leave group_2_class_9001`,
          `${tab} leave 2`,
          `${tab} leave class_9001`,
          // Tells every open tab, not only the one that joined, to re-read the user.
          `${tab} emit classChanged {"classId":1234}`,
        ])
      );
    }
    for (const tab of [tab1, tab2]) {
      expect(tab.data.user.class).toBe(1234);
      expect(tab.data.user.group_id).toBeNull();
    }
  });

  it('only tells a student who had no class, since there is no room to leave', async () => {
    const log: Log = [];
    const tab = fakeSocket(log, 'tab', { ...ada(), group_id: undefined });

    await moveStudentSocketsToClass(fakeIo(log, [tab]), {
      email: 'ada@x.edu',
      from: { classId: null, groupId: null },
      to: 1234,
    });

    expect(log).toEqual(['tab emit classChanged {"classId":1234}']);
    expect(tab.data.user.class).toBe(1234);
  });

  it('leaves every other socket alone', async () => {
    const log: Log = [];
    const teammate = fakeSocket(log, 'teammate', { ...ada(), email: 'bob@x.edu' });

    await moveStudentSocketsToClass(fakeIo(log, [teammate]), {
      email: 'ada@x.edu',
      from: { classId: 9001, groupId: 2 },
      to: 1234,
    });

    expect(log).toEqual([]);
    expect(teammate.data.user).toEqual({ ...ada(), email: 'bob@x.edu' });
  });

  it('does not throw when the sockets cannot be listed', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const io = {
      fetchSockets: async () => {
        throw new Error('adapter down');
      },
    } as unknown as SocketIOServer;

    await expect(
      moveStudentSocketsToClass(io, {
        email: 'ada@x.edu',
        from: { classId: 9001, groupId: 2 },
        to: 1234,
      })
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe('reassignStudent', () => {
  // The old group is 2; every write succeeds and every other read is empty.
  function fakeDb() {
    return {
      promise: () => ({
        query: async (sql: string) => {
          if (sql.startsWith('SELECT group_id')) return [[{ group_id: 2 }]];
          return [sql.startsWith('SELECT') ? [] : { affectedRows: 1 }];
        },
      }),
    } as unknown as Pool;
  }
  const res = { status: () => res, json: () => res } as unknown as Response;
  const body = { email: 'ada@x.edu', new_group_id: 5, class_id: 9001 };

  it('moves the student, then tells the group left and the group joined', async () => {
    const log: Log = [];
    const tab = fakeSocket(log, 'tab', ada());

    await new GroupController(fakeDb(), fakeIo(log, [tab])).reassignStudent(
      { body } as AuthRequest,
      res
    );

    const at = (line: string) => log.indexOf(line);
    expect(at('tab join group_5_class_9001')).toBeGreaterThanOrEqual(0);
    // The student is out of group 2's room before group 2 hears they left,
    // and in group 5's before group 5 hears they arrived.
    expect(at('tab leave group_2_class_9001')).toBeLessThan(
      at('room group_2_class_9001 emit studentRemovedFromGroup')
    );
    expect(at('tab join group_5_class_9001')).toBeLessThan(
      at('room group_5_class_9001 emit studentAddedToGroup')
    );
  });

  it('tells nobody anything when the student is "moved" to the group they are in', async () => {
    const log: Log = [];
    const tab = fakeSocket(log, 'tab', ada());

    await new GroupController(fakeDb(), fakeIo(log, [tab])).reassignStudent(
      { body: { ...body, new_group_id: 2 } } as AuthRequest,
      res
    );

    expect(log).not.toContain('room group_2_class_9001 emit studentRemovedFromGroup');
    expect(log).not.toContain('tab leave group_2_class_9001');
    expect(log.filter((line) => line.includes('groupChanged'))).toEqual([]);
  });
});
