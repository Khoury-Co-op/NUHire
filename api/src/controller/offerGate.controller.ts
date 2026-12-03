// src/controller/offerGate.controller.ts

import { Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { AuthRequest } from '../models/AuthRequest';
import { dbErrorStatus } from '../config/database';
import { OfferGateRepository } from '../repository/offerGate.repository';

// The teacher's override for make offer's "every member confirms" gate. It opens
// the gate without moving the group, so the group still sends its own offer.
// Stored as Step_Completion rows for `offer`, so it outlives a restart and the
// page can poll it from GET /groups/barrier-status?step=offer.
export class OfferGateController {
  constructor(
    private offerGate: OfferGateRepository,
    private io: SocketIOServer
  ) {}

  release = async (req: AuthRequest, res: Response): Promise<void> => {
    const classId = Number(req.body.class_id);
    const groupId = Number(req.body.group_id);

    if (!Number.isInteger(classId) || !Number.isInteger(groupId) || !classId || !groupId) {
      res.status(400).json({ error: 'Missing required fields: class_id, group_id' });
      return;
    }

    try {
      const outcome = await this.offerGate.release({ groupId, classId });

      if (outcome.result === 'noRoster') {
        res.status(404).json({
          error: `No students on the roster for group ${groupId} in class ${classId}`,
        });
        return;
      }
      if (outcome.result === 'wrongStep') {
        res.status(400).json({
          error: `Group ${groupId} in class ${classId} is at ${outcome.currentStep}, not make offer`,
          current_step: outcome.currentStep,
        });
        return;
      }

      // Audit, like force-advance: an override someone may need to reconstruct.
      console.info(
        `[AUDIT] release-offer-gate: ${req.user?.email} released group ${groupId} in class ${classId}`
      );

      this.io.to(`group_${groupId}_class_${classId}`).emit('offerGateReleased', {
        groupId,
        classId,
      });

      res.json({ message: 'Offer gate released', class_id: classId, group_id: groupId });
    } catch (error) {
      console.error('Error releasing the offer gate:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to release the offer gate' });
    }
  };
}
