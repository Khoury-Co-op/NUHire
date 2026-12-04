import { Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { AuthRequest } from '../models/AuthRequest';
import { UsersRepository } from '../repository/users.repository';

/** One row of the professor's roster file, as the browser sends it. */
interface Assignment {
  email?: unknown;
  group_id?: unknown;
}

/** What happened to one row, under the list it is reported in. */
type Outcome =
  | {
      kind: 'successful';
      row: { email: string; group_id: unknown; action: 'inserted' | 'updated' };
    }
  | { kind: 'failed'; row: { email: unknown; error: string } }
  | { kind: 'skipped'; row: { skipped: true; email: unknown; reason: string } };

// This is returned to the browser in `failed[]`, so it is a fixed message: the
// real error would put MySQL's table and column names on the professor's
// roster-import screen. The real error stays in the log.
const failure = (email: unknown): Outcome => ({
  kind: 'failed',
  row: { email, error: 'Failed to assign this student' },
});

export class CSVController {
  constructor(
    private users: UsersRepository,
    private io: SocketIOServer
  ) {}

  importCSV = async (req: AuthRequest, res: Response): Promise<void> => {
    const { class_id, assignments } = req.body;

    if (!class_id || !Array.isArray(assignments)) {
      res.status(400).json({
        error: 'class_id and assignments array are required',
      });
      return;
    }

    if (assignments.length === 0) {
      res.status(400).json({
        error: 'assignments array cannot be empty',
      });
      return;
    }

    const classId = Number(class_id);
    if (!Number.isInteger(classId) || classId <= 0) {
      res.status(400).json({ error: 'class_id must be a class number' });
      return;
    }

    const outcomes = await Promise.all(
      assignments.map((assignment: Assignment) => this.assign(assignment, classId))
    );
    const rows = (kind: Outcome['kind']) =>
      outcomes.filter((outcome) => outcome.kind === kind).map((outcome) => outcome.row);
    const successful = rows('successful');
    const failed = rows('failed');
    const skipped = rows('skipped');

    if (successful.length > 0) {
      this.io.to(`class_${classId}`).emit('csvGroupsImported', {
        class_id,
        successful_count: successful.length,
        total_processed: assignments.length,
        message: `${successful.length} group assignments imported successfully`,
      });
    }

    res.json({
      message: 'CSV import completed',
      class_id,
      total_assignments: assignments.length,
      successful: successful.length,
      failed: failed.length,
      skipped: skipped.length,
      results: {
        successful,
        failed,
        skipped,
      },
    });
  };

  private assign = async ({ email, group_id }: Assignment, classId: number): Promise<Outcome> => {
    if (!email || !group_id) {
      return {
        kind: 'skipped',
        row: { skipped: true, email, reason: 'Missing email or group_id' },
      };
    }

    const groupId = Number(group_id);
    if (typeof email !== 'string' || !Number.isInteger(groupId)) return failure(email);

    try {
      const action = await this.users.assignToGroup(email, { groupId, classId });
      return { kind: 'successful', row: { email, group_id, action } };
    } catch (err) {
      console.error(`Database error for ${email}:`, err);
      return failure(email);
    }
  };
}
