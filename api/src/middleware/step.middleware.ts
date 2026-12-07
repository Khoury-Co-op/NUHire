// src/middleware/step.middleware.ts

import { Response, NextFunction } from 'express';
import { AuthRequest } from '../models/AuthRequest';
import { isAdmin } from '../models/User';
import { STEP_ORDER } from '../config/steps';
import { ProgressRepository } from '../repository/progress.repository';

const ORDER: readonly string[] = STEP_ORDER;

// Refuses the request unless stored step has reached minStep, and, with
// maxStep, has not gone past it. Admin can still pass them through manually.
export const requireStep =
  (progress: ProgressRepository, minStep: string, maxStep?: string) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (isAdmin(req.user)) {
      next();
      return;
    }

    const email = req.user?.email;
    if (!email) {
      res.status(401).json({ error: 'Not signed in' });
      return;
    }

    const crn = req.user?.class;
    const groupId = req.user?.group_id;
    if (!crn || !groupId) {
      res.status(409).json({ error: 'You are not assigned to a group yet', currentStep: 'none' });
      return;
    }

    // Scoped to the student's current class and group so a row left over
    // from before a move does not let them act at the old group's step.
    let stored: string;
    try {
      stored = await progress.stepIn(email, { groupId, classId: crn });
    } catch (err) {
      console.error('Error checking step:', err);
      res.status(500).json({ error: 'Could not verify your step' });
      return;
    }

    if (ORDER.indexOf(stored) < ORDER.indexOf(minStep)) {
      res.status(409).json({ error: 'Step not reached yet', currentStep: stored });
      return;
    }
    if (maxStep && ORDER.indexOf(stored) > ORDER.indexOf(maxStep)) {
      res.status(409).json({ error: 'That step is already over', currentStep: stored });
      return;
    }
    next();
  };
