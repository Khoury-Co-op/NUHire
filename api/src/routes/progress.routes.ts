// src/routes/progress.routes.ts
import { Router } from 'express';
import { Pool } from 'mysql2';
import { Server as SocketIOServer } from 'socket.io';
import { ProgressController } from '../controller/progress.controller';
import { requireAuth } from '../middleware/auth.middleware';

export default (db: Pool, io: SocketIOServer): Router => {
  const router = Router();
  const progressController = new ProgressController(db, io);

  router.get('/user/:email', requireAuth, progressController.getProgressByUser);
  router.post('/', requireAuth, progressController.updateProgress);

  return router;
};
