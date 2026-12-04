// src/routes/interview.routes.ts
import { Router } from 'express';
import { Pool } from 'mysql2';
import { Server as SocketIOServer } from 'socket.io';
import { PrismaDb } from '../config/database';
import { InterviewController } from '../controller/interview.controller';
import { createInterviewRatingsRepository } from '../repository/interviewRatings.repository';
import { requireAuth } from '../middleware/auth.middleware';
import { requireStep } from '../middleware/step.middleware';
import { createProgressRepository } from '../repository/progress.repository';

export default (db: Pool, prisma: PrismaDb, io: SocketIOServer): Router => {
  const router = Router();
  const atInterview = requireStep(createProgressRepository(prisma), 'interview');
  const interviewController = new InterviewController(
    db,
    io,
    createInterviewRatingsRepository(prisma)
  );

  router.get('/status/finished-count', requireAuth, interviewController.getFinishedCount);
  router.post(
    '/status/finished',
    requireAuth,
    atInterview,
    interviewController.updateFinishedStatus
  );
  router.get('/group/:group_id', requireAuth, interviewController.getInterviewsByGroup);
  router.get('/popup/:resId/:groupId/:classId', requireAuth, interviewController.getInterviewPopup);
  router.get('/group-size/:group_id/:class_id', requireAuth, interviewController.getGroupSize);
  router.post('/rating', requireAuth, atInterview, interviewController.saveRating);
  router.get('/my-votes', requireAuth, atInterview, interviewController.getMyVotes);

  return router;
};
