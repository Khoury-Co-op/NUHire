import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express, { type Response } from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import type { Pool } from 'mysql2';
import type { Server as SocketIOServer } from 'socket.io';
import type { DbClient, PrismaDb } from '../src/config/database';
import groupRoutes from '../src/routes/group.routes';
import type { User } from '../src/models/User';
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

describe('GET /groups/students-by-class/:classId', () => {
  const PROF: Partial<User> = { id: 1, email: 'prof@example.test', affiliation: 'admin' };
  const STUDENT: Partial<User> = { id: 2, email: 's@example.test', affiliation: 'student' };
  let user: Partial<User> = PROF;
  let teaches = true;
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const db = {} as Pool;
    // requireClassModerator asks Prisma's Moderator table whether the caller teaches the class.
    const prisma = {
      users: { findMany: async () => [] },
      moderator: { findFirst: async () => (teaches ? { id: 1 } : null) },
    } as unknown as PrismaDb;
    const app = express();
    app.use((req, _res, next) => {
      Object.assign(req, { isAuthenticated: () => true, user });
      next();
    });
    app.use('/groups', groupRoutes(db, prisma, {} as SocketIOServer));
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/groups`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const get = async () => (await fetch(`${base}/students-by-class/9001`)).status;

  it("answers a professor of the class, and refuses another class's professor and a student", async () => {
    user = PROF;
    teaches = true;
    expect(await get()).toBe(200);
    teaches = false;
    expect(await get()).toBe(403);
    user = STUDENT;
    expect(await get()).toBe(403);
  });
});
