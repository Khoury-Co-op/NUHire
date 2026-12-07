import { Router } from 'express';
import { PrismaDb } from '../config/database';
import { SessionController } from '../controller/session.controller';
import { requireClassModerator } from '../middleware/auth.middleware';
import { createSessionRepository } from '../repository/session.repository';
import { createModeratorRepository } from '../repository/moderator.repository';

export default (prisma: PrismaDb): Router => {
  const router = Router();
  const sessionController = new SessionController(createSessionRepository(prisma));
  const teachesClass = requireClassModerator(createModeratorRepository(prisma), 'classId');

  router.post('/:classId/start', teachesClass, sessionController.start);
  router.post('/:classId/end', teachesClass, sessionController.end);
  router.get('/:classId/live', teachesClass, sessionController.getLive);
  router.post(
    '/:classId/:sessionId/release-results',
    teachesClass,
    sessionController.releaseResults
  );
  router.get('/:classId', teachesClass, sessionController.list);

  return router;
};
