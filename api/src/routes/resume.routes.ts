// src/routes/resume.routes.ts
import { Router } from 'express';
import { Pool } from 'mysql2';
import { ResumeController } from '../controller/resume.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { requireStep } from '../middleware/step.middleware';
import { Screens } from '../config/screeningQueue';

export default (db: Pool, screens: Screens): Router => {
  const router = Router();
  const resumeController = new ResumeController(db, screens);

  router.post('/vote', requireAuth, requireStep(db, 'res_1'), resumeController.submitVote);
  router.get('/student/:student_id', requireAuth, resumeController.getResumesByStudent);
  router.get('/finished-count/:group_id/:class_id', requireAuth, resumeController.getFinishedCount);

  return router;
};
