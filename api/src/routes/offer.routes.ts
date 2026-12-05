import { Router } from 'express';
import { Pool } from 'mysql2';
import { PrismaDb } from '../config/database';
import { OfferController } from '../controller/offer.controller';
import { requireAuth, requireAdmin, requireClassModerator } from '../middleware/auth.middleware';
import { requireStep } from '../middleware/step.middleware';
import { createModeratorRepository } from '../repository/moderator.repository';
import { createProgressRepository } from '../repository/progress.repository';

export default (db: Pool, prisma: PrismaDb): Router => {
  const router = Router();
  const offerController = new OfferController(db);

  router.post(
    '/',
    requireAuth,
    requireStep(createProgressRepository(prisma), 'offer'),
    offerController.createOffer
  );
  router.get(
    '/group/:group_id/class/:class_id',
    requireAuth,
    offerController.getOffersByGroupAndClass
  );
  router.get(
    '/group/:group_id/class/:class_id/candidate/:candidate_id',
    requireClassModerator(createModeratorRepository(prisma)),
    offerController.getOfferVotes
  );
  // Accept or reject: teachers only, so a student cannot accept their own group's offer.
  router.put('/:offer_id', requireAdmin, offerController.updateOffer);

  return router;
};
