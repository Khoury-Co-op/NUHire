import { User as AppUser } from '../models/User';

declare global {
  namespace Express {
    interface User extends AppUser {}
    interface Request {
      user?: AppUser;
    }
  }
}

declare module 'express-session' {
  interface SessionData {
    isModerator?: boolean;
    // Keycloak's refresh token from login, so Log out can end the Keycloak
    // session too (config/keycloakLogout.ts). Never sent to the browser.
    keycloakRefreshToken?: string;
  }
}
