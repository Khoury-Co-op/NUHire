import { Router } from 'express';
import { PrismaDb } from '../config/database';
import { DebriefController } from '../controller/debrief.controller';
import { requireAuth, requireClassModerator, requireStudent } from '../middleware/auth.middleware';
import { requireResultsReleased } from '../middleware/results.middleware';
import { requireStep } from '../middleware/step.middleware';
import { createDebriefRepository } from '../repository/debrief.repository';
import { createSessionRepository } from '../repository/session.repository';
import { createModeratorRepository } from '../repository/moderator.repository';
import { createProgressRepository } from '../repository/progress.repository';

export default (prisma: PrismaDb): Router => {
  const router = Router();
  const debriefController = new DebriefController(createDebriefRepository(prisma));

  // Open once the student's group reaches the last step, so nobody sees the
  // other groups' picks while they're still making their own, and once the
  // professor has released the results.
  router.get(
    '/',
    requireAuth,
    requireStudent,
    requireStep(createProgressRepository(prisma), 'employer'),
    requireResultsReleased(createSessionRepository(prisma)),
    debriefController.getClassDebrief
  );

  router.get(
    '/class/:classId',
    requireClassModerator(createModeratorRepository(prisma), 'classId'),
    debriefController.getClassDebriefFor
  );

  return router;
};
