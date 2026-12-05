// src/routes/csv.routes.ts
import { Router } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { PrismaDb } from '../config/database';
import { CSVController } from '../controller/csv.controller';
import { requireAdmin } from '../middleware/auth.middleware';
import { createUsersRepository } from '../repository/users.repository';

export default (prisma: PrismaDb, io: SocketIOServer): Router => {
  const router = Router();
  const csvController = new CSVController(createUsersRepository(prisma), io);

  router.post('/import', requireAdmin, csvController.importCSV);

  return router;
};
