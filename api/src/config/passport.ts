// src/config/passport.ts

import passport from 'passport';
import { KeycloakProfile, User, nameFromProfile } from '../models/User';
import { UsersRepository } from '../repository/users.repository';
const KeycloakStrategy = require('passport-keycloak-oauth2-oidc').Strategy;

export function configurePassport(users: UsersRepository): void {
  const keycloak_url = process.env.KEYCLOAK_URL!;
  const keycloak_realm = process.env.KEYCLOAK_REALM!;

  passport.use(
    'keycloak',
    new KeycloakStrategy(
      {
        authServerURL: process.env.KEYCLOAK_URL,
        realm: process.env.KEYCLOAK_REALM,
        clientID: process.env.KEYCLOAK_CLIENT_ID,
        clientSecret: process.env.KEYCLOAK_CLIENT_SECRET,
        callbackURL: process.env.KEYCLOAK_CALLBACK_URL,
        scope: 'openid profile email',
        // The authorize URL carried no `state`, so /auth/keycloak/callback
        // accepted any code anyone sent it: an attacker could start a flow with
        // their own Keycloak account and land a student's browser in that
        // session, which in this app means their group (SEC-19).
        //
        // passport-oauth2 stores the nonce in req.session, so this only works
        // because the session middleware also runs on /auth. app.ts sets
        // saveUninitialized: false, and writing the nonce is what marks the
        // session modified, which is what gets the cookie onto the redirect;
        // without a `state` there is nothing to write and no cookie either.
        state: true,
        authorizationURL: `${keycloak_url}/realms/${keycloak_realm}/protocol/openid-connect/auth`,
        tokenURL: `${keycloak_url}/realms/${keycloak_realm}/protocol/openid-connect/token`,
        userInfoURL: `${keycloak_url}/realms/${keycloak_realm}/protocol/openid-connect/userinfo`,
      },
      async (
        accessToken: string,
        refreshToken: string,
        profile: KeycloakProfile,
        done: (error: unknown, user?: User) => void
      ) => {
        try {
          const userEmail = profile.email;
          if (!userEmail) {
            throw new Error('No email found in Keycloak profile');
          }
          const name = nameFromProfile(profile, userEmail);
          const dbUser =
            (await users.findByEmail(userEmail)) ?? (await users.createFromLogin(userEmail, name));

          return done(null, {
            ...dbUser,
            keycloakProfile: profile,
            keycloakRefreshToken: refreshToken,
          });
        } catch (error) {
          console.error('Error in passport callback:', error);
          return done(error);
        }
      }
    )
  );

  passport.serializeUser((user, done) => {
    done(null, user.id);
  });

  passport.deserializeUser(async (id: number, done) => {
    try {
      done(null, (await users.findById(id)) ?? false);
    } catch (error) {
      done(error);
    }
  });
}
