// src/routes/screening.routes.ts
import { Router } from 'express';
import { PrismaDb } from '../config/database';
import { ScreeningController } from '../controller/screening.controller';
import { Screens } from '../config/screeningQueue';
import { requireGroupMember } from '../middleware/auth.middleware';
import { createModeratorRepository } from '../repository/moderator.repository';

export default (prisma: PrismaDb, screens: Screens): Router => {
  const router = Router();
  const inGroup = requireGroupMember(createModeratorRepository(prisma));
  const screeningController = new ScreeningController(screens);

  // A student reads only their own group's results; a professor, any group in a class they teach.
  router.get('/:classId/:groupId/jobs/:jobId', inGroup, screeningController.listResults);
  router.get(
    '/:classId/:groupId/jobs/:jobId/resumes/:resumeId',
    inGroup,
    screeningController.getResult
  );

  return router;
};
