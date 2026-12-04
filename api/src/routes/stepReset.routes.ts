import { Router } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { PrismaDb } from '../config/database';
import { StepResetController } from '../controller/stepReset.controller';
import { requireClassModerator } from '../middleware/auth.middleware';
import { createStepResetRepository } from '../repository/stepReset.repository';
import { createModeratorRepository } from '../repository/moderator.repository';

export default (prisma: PrismaDb, io: SocketIOServer): Router => {
  const router = Router();
  const stepResetController = new StepResetController(createStepResetRepository(prisma), io);
  const teachesClass = requireClassModerator(createModeratorRepository(prisma), 'classId');

  router.get('/:classId/:groupId/:step', teachesClass, stepResetController.preview);
  router.post('/:classId/:groupId/:step', teachesClass, stepResetController.reset);

  return router;
};
