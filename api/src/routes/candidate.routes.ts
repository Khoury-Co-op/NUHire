// src/routes/candidate.routes.ts
import { Router } from 'express';
import { Pool } from 'mysql2';
import { PrismaDb } from '../config/database';
import { decidedShortlist } from '../config/groupVoteState';
import { CandidateController } from '../controller/candidate.controller';
import { requireAuth, requireClassModerator, requireStudent } from '../middleware/auth.middleware';
import { createCandidateRepository } from '../repository/candidate.repository';

export default (db: Pool, prisma: PrismaDb): Router => {
  const router = Router();
  const candidateController = new CandidateController(
    createCandidateRepository(prisma),
    (classId, groupId) => decidedShortlist(db, classId, groupId)
  );

  router.get('/shortlist', requireStudent, candidateController.getShortlist);
  // Professors only: it ranks each group's resume votes.
  router.get(
    '/by-groups/:classId/:groupIds',
    requireClassModerator(db, 'classId'),
    candidateController.getCandidatesByGroups
  );
  router.get('/by-class/:classId', requireAuth, candidateController.getCandidatesByClass);
  router.get('/resume/:resume_number', requireAuth, candidateController.getCandidateByResumeNumber);
  router.get(
    '/resume-with-file/:resume_number',
    requireAuth,
    candidateController.getCandidateByResumeNumberWithFile
  );

  return router;
};
