import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import { endKeycloakSession } from '../src/config/keycloakLogout';
import { AuthController } from '../src/controller/auth.controller';
import type { AuthRequest } from '../src/models/AuthRequest';
import type { GroupsRepository } from '../src/repository/groups.repository';
import type { UsersRepository } from '../src/repository/users.repository';

// Log out used to end only NUHire's session. Keycloak's stayed, so on a shared
// computer the next "Continue with school login" signed the last person back in.

const ENV = {
  KEYCLOAK_URL: 'http://kc.test',
  KEYCLOAK_REALM: 'NUHire-Realm',
  KEYCLOAK_CLIENT_ID: 'NUHire-Client',
  KEYCLOAK_CLIENT_SECRET: 'client-secret',
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  for (const [key, value] of Object.entries(ENV)) vi.stubEnv(key, value);
  fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('endKeycloakSession', () => {
  it("posts the refresh token and client credentials to the realm's logout endpoint", async () => {
    expect(await endKeycloakSession('refresh-1')).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://kc.test/realms/NUHire-Realm/protocol/openid-connect/logout');
    const body = new URLSearchParams(init.body);
    expect(body.get('refresh_token')).toBe('refresh-1');
    expect(body.get('client_id')).toBe('NUHire-Client');
    expect(body.get('client_secret')).toBe('client-secret');
  });

  it('does nothing without a token, e.g. a session from before this change', async () => {
    expect(await endKeycloakSession(undefined)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports failure instead of throwing when Keycloak is down', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await endKeycloakSession('refresh-1')).toBe(false);
  });
});

describe('GET /auth/keycloak/callback', () => {
  // Without the token in the session, Log out has nothing to send Keycloak and
  // quietly leaves its session in place, so this is the half that can rot.
  it('keeps the refresh token in the session that survives the login', () => {
    const controller = new AuthController(
      { findByEmail: async () => null } as unknown as UsersRepository,
      {} as GroupsRepository
    );
    const handler = controller.handleKeycloakCallback[2] as (
      req: AuthRequest,
      res: Response
    ) => void;
    const fresh = { save: (cb: () => void) => cb() } as Record<string, unknown>;
    const req = {
      user: { id: 7, email: 'student@example.test', keycloakRefreshToken: 'refresh-4' },
      session: {
        // express-session replaces req.session, so a value set before this is lost.
        regenerate(cb: (err?: unknown) => void) {
          req.session = fresh;
          cb();
        },
      },
      login: (_user: unknown, cb: (err?: unknown) => void) => cb(),
    } as unknown as AuthRequest & { session: unknown };
    const res = { cookie: () => res, redirect: () => res } as unknown as Response;

    handler(req, res);

    expect(fresh.keycloakRefreshToken).toBe('refresh-4');
  });
});

describe('POST /auth/logout', () => {
  const controller = () => new AuthController({} as UsersRepository, {} as GroupsRepository);

  const fakeLogout = (token?: string) => {
    const order: string[] = [];
    const req = {
      session: {
        keycloakRefreshToken: token,
        destroy: (cb: () => void) => {
          order.push('destroy');
          cb();
        },
      },
      logout: (cb: (err?: unknown) => void) => {
        order.push('logout');
        cb();
      },
    } as unknown as AuthRequest;
    const out: { status?: number } = {};
    const res = {
      clearCookie: () => res,
      status: (code: number) => {
        out.status = code;
        return res;
      },
      json: () => res,
    } as unknown as Response;
    return { req, res, out, order };
  };

  it('ends the Keycloak session before the NUHire one', async () => {
    const { req, res, out, order } = fakeLogout('refresh-2');
    fetchMock.mockImplementation(async () => {
      order.push('keycloak');
      return { ok: true, status: 204 };
    });
    await controller().logout(req, res, vi.fn());
    expect(order).toEqual(['keycloak', 'logout', 'destroy']);
    expect(out.status).toBe(200);
  });

  it('still logs out of NUHire when Keycloak cannot be reached', async () => {
    const { req, res, out, order } = fakeLogout('refresh-3');
    fetchMock.mockRejectedValue(new Error('timeout'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await controller().logout(req, res, vi.fn());
    expect(order).toEqual(['logout', 'destroy']);
    expect(out.status).toBe(200);
  });
});
