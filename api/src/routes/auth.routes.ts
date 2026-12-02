// src/routes/auth.routes.ts
import { Router } from 'express';
import { PrismaDb } from '../config/database';
import { AuthController } from '../controller/auth.controller';
import { createGroupsRepository } from '../repository/groups.repository';
import { createUsersRepository } from '../repository/users.repository';

export default (prisma: PrismaDb): Router => {
  const router = Router();
  const authController = new AuthController(
    createUsersRepository(prisma),
    createGroupsRepository(prisma)
  );

  router.get('/keycloak', authController.initiateKeycloakAuth);
  router.get('/keycloak/callback', ...authController.handleKeycloakCallback);
  router.get('/user', authController.getAuthenticatedUser);
  router.post('/logout', authController.logout);
  router.post('/moderator-login', authController.moderatorLogin);
  router.get('/verify-moderator', authController.verifyModerator);
  router.get('/post-signup-redirect', authController.handlePostSignupRedirect);

  return router;
};
