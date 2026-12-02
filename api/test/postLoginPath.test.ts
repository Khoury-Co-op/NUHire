import { describe, expect, it } from 'vitest';
import type { Response } from 'express';
import { AuthController, postLoginPath } from '../src/controller/auth.controller';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { User } from '../src/models/User';
import type { GroupsRepository } from '../src/repository/groups.repository';
import type { UsersRepository } from '../src/repository/users.repository';

// postLoginPath is the single decision for where a user lands after login. The
// callback, a repeat callback and the post-signup redirect each used to decide
// on their own, and disagreed.

function fakeGroups({ started = false, fails = false } = {}): GroupsRepository {
  return {
    isStarted: async () => {
      if (fails) throw new Error('db down');
      return started;
    },
  };
}

function fakeUsers(user: User | null): UsersRepository {
  const unused = async (): Promise<never> => {
    throw new Error('not used here');
  };
  return { findByEmail: async () => user, findById: unused, createFromLogin: unused };
}

const student = (over: Partial<User> = {}): User => ({
  id: 8,
  f_name: 'Sam',
  l_name: 'Student',
  email: 'sam@x.edu',
  affiliation: 'student',
  group_id: 1,
  class: 1,
  seen: 1,
  ...over,
});

const name = { firstName: 'Sam', lastName: 'Student' };

describe('postLoginPath', () => {
  it('sends an admin to the advisor dashboard', async () => {
    const path = await postLoginPath(
      fakeGroups(),
      student({ affiliation: 'admin' }),
      'a@x.edu',
      name
    );
    expect(path).toBe('/advisor-dashboard?name=Sam%20Student');
  });

  it('sends someone with no Users row to the signup form', async () => {
    const path = await postLoginPath(fakeGroups(), null, 'new@x.edu', name);
    expect(path).toBe('/signupform?email=new%40x.edu&firstName=Sam&lastName=Student');
  });

  it('sends a first-time login (affiliation none) to the signup form', async () => {
    const path = await postLoginPath(
      fakeGroups(),
      student({ affiliation: 'none' }),
      'n@x.edu',
      name
    );
    expect(path).toMatch(/^\/signupform\?/);
  });

  it('sends a profile with no last name to the signup form', async () => {
    const path = await postLoginPath(fakeGroups(), student({ l_name: '' }), 'n@x.edu', name);
    expect(path).toMatch(/^\/signupform\?/);
  });

  it('does not print "undefined" into the signup form for a one-word name', async () => {
    const path = await postLoginPath(fakeGroups(), null, 'n@x.edu', { firstName: 'Cher' });
    expect(path).toBe('/signupform?email=n%40x.edu&firstName=Cher&lastName=');
  });

  it('holds a student whose group has not started on the waiting page', async () => {
    expect(await postLoginPath(fakeGroups(), student(), 's@x.edu', name)).toBe('/waitingGroup');
  });

  it('holds a student who is not in a group yet on the waiting page', async () => {
    const groups = fakeGroups({ started: true });
    expect(await postLoginPath(groups, student({ group_id: null }), 's@x.edu', name)).toBe(
      '/waitingGroup'
    );
  });

  it('holds a student with no class yet on the waiting page', async () => {
    const groups = fakeGroups({ started: true });
    expect(await postLoginPath(groups, student({ class: null }), 's@x.edu', name)).toBe(
      '/waitingGroup'
    );
  });

  it('holds a student on the waiting page when the group check fails', async () => {
    const groups = fakeGroups({ fails: true });
    expect(await postLoginPath(groups, student(), 's@x.edu', name)).toBe('/waitingGroup');
  });

  it('sends a started student who has not seen the intro to /about', async () => {
    const groups = fakeGroups({ started: true });
    expect(await postLoginPath(groups, student({ seen: 0 }), 's@x.edu', name)).toBe('/about');
  });

  it('sends a started student who has seen the intro to the dashboard', async () => {
    const groups = fakeGroups({ started: true });
    expect(await postLoginPath(groups, student(), 's@x.edu', name)).toBe(
      '/dashboard?name=Sam%20Student'
    );
  });
});

// The two non-reference paths changed behaviour; pin the changes.
function captureRedirect(): { res: Response; done: Promise<string> } {
  let resolve: (url: string) => void = () => {};
  const done = new Promise<string>((r) => (resolve = r));
  const res = { redirect: (url: string) => resolve(url) } as unknown as Response;
  return { res, done };
}

function loggedIn(user: User): AuthRequest {
  return { isAuthenticated: () => true, user, query: {} } as unknown as AuthRequest;
}

describe('the other two paths now use the same decision', () => {
  process.env.REACT_APP_FRONT_URL = 'http://front';

  it('post-signup: an incomplete profile goes back to the signup form', async () => {
    const incomplete = student({ affiliation: 'none' });
    const controller = new AuthController(fakeUsers(incomplete), fakeGroups());
    const { res, done } = captureRedirect();
    controller.handlePostSignupRedirect(loggedIn(incomplete), res);
    expect(await done).toMatch(/^http:\/\/front\/signupform\?/);
  });

  it('repeat callback: a student whose group has not started waits', async () => {
    const s = student();
    const controller = new AuthController(fakeUsers(s), fakeGroups());
    const { res, done } = captureRedirect();
    const firstStep = controller.handleKeycloakCallback[0] as (
      req: AuthRequest,
      res: Response,
      next: () => void
    ) => void;
    firstStep(loggedIn(s), res, () => {});
    expect(await done).toBe('http://front/waitingGroup');
  });
});
