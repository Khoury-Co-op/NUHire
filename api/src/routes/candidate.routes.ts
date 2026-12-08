// src/routes/candidate.routes.ts
import { Router } from 'express';
import { Pool } from 'mysql2';
import { PrismaDb } from '../config/database';
import { decidedShortlist } from '../config/groupVoteState';
import { CandidateController } from '../controller/candidate.controller';
import { requireAuth, requireClassModerator, requireStudent } from '../middleware/auth.middleware';
import { requireStep } from '../middleware/step.middleware';
import { createCandidateRepository } from '../repository/candidate.repository';
import { createModeratorRepository } from '../repository/moderator.repository';
import { createProgressRepository } from '../repository/progress.repository';

export default (db: Pool, prisma: PrismaDb): Router => {
  const router = Router();
  const candidateController = new CandidateController(
    createCandidateRepository(prisma),
    (classId, groupId) => decidedShortlist(db, classId, groupId)
  );

  // From interviews on: the ranking shows teammates' resume votes, which a
  // student must not see while still making their own calls.
  router.get(
    '/shortlist',
    requireStudent,
    requireStep(createProgressRepository(prisma), 'interview'),
    candidateController.getShortlist
  );
  // Professors only: it ranks each group's resume votes.
  router.get(
    '/by-groups/:classId/:groupIds',
    requireClassModerator(createModeratorRepository(prisma), 'classId'),
    candidateController.getCandidatesByGroups
  );
  // Professors of this class only: it lists every candidate the class voted on.
  router.get(
    '/by-class/:classId',
    requireClassModerator(createModeratorRepository(prisma), 'classId'),
    candidateController.getCandidatesByClass
  );
  router.get('/resume/:resume_number', requireAuth, candidateController.getCandidateByResumeNumber);
  router.get(
    '/resume-with-file/:resume_number',
    requireAuth,
    candidateController.getCandidateByResumeNumberWithFile
  );

  return router;
};
