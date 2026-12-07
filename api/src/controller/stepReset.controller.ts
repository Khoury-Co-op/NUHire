import { Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { dbErrorStatus } from '../config/database';
import { STEP_TO_ROUTE } from '../config/steps';
import { AuthRequest } from '../models/AuthRequest';
import { GroupKey } from '../models/GroupKey';
import {
  RESETTABLE_STEPS,
  ResettableStep,
  StepResetEvent,
  isResettableStep,
} from '../models/StepReset';
import { StepResetRepository } from '../repository/stepReset.repository';

type Parsed = { group: GroupKey; step: ResettableStep } | { error: string };

// requireClassModerator has already checked the class in the URL and that the
// caller teaches it.
function parse(req: AuthRequest): Parsed {
  const groupId = Number(req.params.groupId);
  if (!Number.isInteger(groupId) || groupId <= 0) return { error: 'Invalid group' };
  const { step } = req.params;
  if (!isResettableStep(step)) {
    return { error: `Step must be one of: ${RESETTABLE_STEPS.join(', ')}` };
  }
  return { group: { groupId, classId: Number(req.params.classId) }, step };
}

// Resets one step for one group, as opposed to the job reset, which erases all
// of a group's work.
export class StepResetController {
  constructor(
    private resets: StepResetRepository,
    private io: SocketIOServer
  ) {}

  // What a reset would erase, for the confirmation the professor must pass.
  preview = async (req: AuthRequest, res: Response): Promise<void> => {
    const parsed = parse(req);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    try {
      res.json(await this.resets.preview(parsed.group, parsed.step));
    } catch (error) {
      console.error('Error building step reset preview:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Could not load what the reset would erase' });
    }
  };

  // `confirm` must be exactly `true`, so a request that did not come through the
  // confirmation erases nothing.
  reset = async (req: AuthRequest, res: Response): Promise<void> => {
    const parsed = parse(req);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    if (req.body?.confirm !== true) {
      res.status(400).json({ error: 'Confirm the reset to erase this step' });
      return;
    }
    const { group, step } = parsed;

    try {
      const result = await this.resets.reset(group, step);
      if (result.status === 'not-current') {
        res.status(409).json({
          error: `The group is at ${result.currentStep}; only its current step can be reset`,
        });
        return;
      }

      // Audit, as for force-advance: erasing a group's work is something
      // someone will need to reconstruct later.
      console.info(
        `[AUDIT] step-reset: ${req.user?.email} reset ${step} for group ${group.groupId} in class ${group.classId}`
      );

      const event: StepResetEvent = { step, targetPage: STEP_TO_ROUTE[step] };
      this.io.to(`group_${group.groupId}_class_${group.classId}`).emit('stepReset', event);
      res.json({ message: 'Step reset', step, erased: result.erased });
    } catch (error) {
      console.error('Error resetting step:', error);
      res.status(dbErrorStatus(error)).json({ error: 'Failed to reset the step' });
    }
  };
}
