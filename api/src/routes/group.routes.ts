// src/routes/group.routes.ts
import { Router } from 'express';
import { Pool } from 'mysql2';
import { PrismaDb } from '../config/database';
import { Server as SocketIOServer } from 'socket.io';
import { GroupController } from '../controller/group.controller';
import { CatchUpController } from '../controller/catchUp.controller';
import { RosterController } from '../controller/roster.controller';
import { createGroupsRepository } from '../repository/groups.repository';
import { OfferGateController } from '../controller/offerGate.controller';
import { createOfferGateRepository } from '../repository/offerGate.repository';
import {
  requireAuth,
  requireAdmin,
  requireClassModerator,
  requireStudent,
} from '../middleware/auth.middleware';
import { createModeratorRepository } from '../repository/moderator.repository';

export default (db: Pool, prisma: PrismaDb, io: SocketIOServer): Router => {
  const router = Router();
  const groupController = new GroupController(db, io);
  const catchUpController = new CatchUpController(db, io);
  const rosterController = new RosterController(createGroupsRepository(prisma));
  const offerGateController = new OfferGateController(createOfferGateRepository(prisma), io);

  // Advisor only: anything that changes the class, and the roster reads that
  // return every student's name and email.
  router.get('/', requireAdmin, groupController.getGroups);
  router.post('/create-groups', requireAdmin, groupController.createGroups);
  // Professors of this class only: the roster holds every student's email.
  router.get(
    '/students-by-class/:classId',
    requireClassModerator(createModeratorRepository(prisma), 'classId'),
    rosterController.getStudentsByClass
  );
  router.patch('/reassign-student', requireAdmin, groupController.reassignStudent);
  router.patch('/remove-from-group', requireAdmin, groupController.removeFromGroup);
  router.patch('/start-all-groups', requireAdmin, groupController.startAllGroups);
  router.patch('/start-group', requireAdmin, groupController.startGroup);
  router.post('/add-student', requireAdmin, groupController.addStudent);
  router.post('/create-single-group', requireAdmin, groupController.createSingleGroup);
  router.delete('/delete-student', requireAdmin, groupController.deleteStudent);
  // The professor's override for a stuck group. Admin only: it moves a whole
  // group's progress, so a student able to call it could drag their own team
  // past a step they have not done.
  router.post('/force-advance', requireAdmin, groupController.forceAdvance);
  // The same override for make offer's "everyone confirms" gate, which lets the
  // group make its offer instead of moving it past the step.
  router.post(
    '/release-offer-gate',
    requireClassModerator(createModeratorRepository(prisma)),
    offerGateController.release
  );
  router.get(
    '/live/:classId',
    requireClassModerator(createModeratorRepository(prisma), 'classId'),
    groupController.getLiveClass
  );

  // Students read their own group's state from these.
  router.get('/started/:classId/:groupId', requireAuth, groupController.getGroupStarted);
  router.get('/seen', requireAuth, groupController.getGroupsSeen);
  router.get('/getProgress/:classId/:groupId', requireAuth, groupController.getProgress);
  // The non-socket way to ask whether the group's barrier is open. A student
  // whose socket dropped cannot receive the release event, and the client stops
  // retrying after five attempts; this is how they recover without one. The
  // handler checks the caller is in the group it names.
  router.get('/barrier-status/:classId/:groupId', requireAuth, groupController.getBarrierStatus);

  // A late student's way to their group's current step. Identity is the session.
  router.get('/catch-up', requireStudent, catchUpController.getCatchUp);
  router.post('/catch-up', requireStudent, catchUpController.catchUp);
  return router;
};
