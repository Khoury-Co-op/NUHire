import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { DbClient } from '../src/config/database';
import { RosterController } from '../src/controller/roster.controller';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { RosterStudent } from '../src/models/RosterStudent';
import { createGroupsRepository, type GroupsRepository } from '../src/repository/groups.repository';

// The Manage Groups roster lists a class's students and never its professor.

describe('groups repository: roster', () => {
  it('asks for everyone in the class but its professors, and only the columns the board shows', async () => {
    const findMany = vi.fn(async () => []);
    const db = { users: { findMany } } as unknown as DbClient;
    await createGroupsRepository(db).roster(9001);
    expect(findMany).toHaveBeenCalledWith({
      where: { class: 9001, affiliation: { not: 'admin' } },
      select: { id: true, email: true, f_name: true, l_name: true, group_id: true },
    });
  });
});

describe('getStudentsByClass', () => {
  const ROSTER: RosterStudent[] = [
    { id: 1, email: 's1@example.test', f_name: 'Bea', l_name: 'Test', group_id: null },
  ];

  function setup(roster: GroupsRepository['roster'] = async () => ROSTER) {
    const groups = { isStarted: vi.fn(), roster: vi.fn(roster) };
    const res = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    return { groups, res, controller: new RosterController(groups) };
  }

  const req = (classId: string) => ({ params: { classId } }) as unknown as AuthRequest;

  it('answers the roster for the class in the URL', async () => {
    const { groups, res, controller } = setup();
    await controller.getStudentsByClass(req('9001'), res as unknown as Response);
    expect(groups.roster).toHaveBeenCalledWith(9001);
    expect(res.json).toHaveBeenCalledWith(ROSTER);
  });

  it.each(['abc', '0', '-3', '1.5', ''])('answers 400 for class id %j', async (classId) => {
    const { groups, res, controller } = setup();
    await controller.getStudentsByClass(req(classId), res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(groups.roster).not.toHaveBeenCalled();
  });

  it('hides the database error behind a fixed message', async () => {
    const { res, controller } = setup(async () => {
      throw new Error("Unknown column 'secret' in 'field list'");
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await controller.getStudentsByClass(req('9001'), res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Failed to fetch students' });
  });
});
