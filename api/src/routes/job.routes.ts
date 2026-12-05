// src/routes/job.routes.ts
import { Router } from 'express';
import { Pool } from 'mysql2';
import { PrismaDb } from '../config/database';
import { Server as SocketIOServer } from 'socket.io';
import { JobController } from '../controller/job.controller';
import { ScreeningController } from '../controller/screening.controller';
import { Screens } from '../config/screeningQueue';
import { requireAuth, requireClassModerator } from '../middleware/auth.middleware';
import { createModeratorRepository } from '../repository/moderator.repository';

export default (db: Pool, prisma: PrismaDb, io: SocketIOServer, screens: Screens): Router => {
  const router = Router();
  const teachesClass = requireClassModerator(createModeratorRepository(prisma));
  const jobController = new JobController(db, io, screens);
  const screeningController = new ScreeningController(screens);

  router.get('/', requireAuth, jobController.getAllJobs);
  router.get('/title', requireAuth, jobController.getJobByTitle);
  router.get('/assignment/:groupId/:classId', requireAuth, jobController.getJobAssignment);

  // Assigning a job with `reset: true` deletes the group's work. Advisor only.
  router.get('/reset-preview/:class_id', teachesClass, jobController.getResetPreview);
  router.post('/', teachesClass, jobController.createJob);
  router.post('/update-job', teachesClass, jobController.updateJob);
  router.post('/assign-job-to-all', teachesClass, jobController.assignJobToAllGroups);
  // Changing a posting's keywords queues its screens again.
  router.put('/:job_id/keywords', teachesClass, screeningController.setKeywords);

  return router;
};
