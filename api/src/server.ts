import dotenv from 'dotenv';
import { Request, Response } from 'express';
import { App } from './app';
import { databaseService, dbErrorStatus } from './config/database';
import { configurePassport } from './config/passport';
import { initializeSocketHandlers } from './config/socket';
import { backfillPdfText } from './config/pdfText';
import { createPdfTextRepository } from './repository/pdfText.repository';
import { createGeminiClient } from './config/geminiClient';
import { DEFAULT_JOB_DESCRIPTIONS } from './config/defaultJobs';
import { realResumesAllowed } from './config/screener';
import {
  fillDefaultKeywords,
  IDLE_QUEUE,
  requeueRefused,
  ScreeningWorker,
  startScreeningWorker,
} from './config/screeningQueue';
import { createScreeningRepository, ScreeningRepository } from './repository/screening.repository';
import { createUsersRepository } from './repository/users.repository';

dotenv.config();

/**
 * SESSION_SECRET is read with `!` in app.ts, so an unset value would run the
 * app signing cookies with `undefined`: every session forgeable, and nothing in
 * the logs to say so (SEC-12b). Boot is the only place to catch it, and the
 * length floor matches the generator in .env.example.
 */
const MIN_SESSION_SECRET_LENGTH = 32;

function assertRequiredEnv(): void {
  const secret = process.env.SESSION_SECRET;

  if (!secret) {
    console.error('SESSION_SECRET is not set. Refusing to start with forgeable sessions.');
    console.error(
      "   Generate one: node -e \"console.log(require('crypto')" +
        ".randomBytes(32).toString('hex'))\""
    );
    process.exit(1);
  }

  if (secret.length < MIN_SESSION_SECRET_LENGTH) {
    console.error(
      `SESSION_SECRET is ${secret.length} characters; at least ${MIN_SESSION_SECRET_LENGTH} are required.`
    );
    process.exit(1);
  }
}

/**
 * See the header of config/database.ts: the socket layer's online-student map
 * is per-process and there is no Socket.IO room adapter, so a second replica
 * splits a group in half and each half misses the other's events. Coolify
 * makes scaling up a one-click accident, so say so loudly at boot (API-1).
 */
function warnIfScaledOut(): void {
  const raw = process.env.INSTANCE_COUNT;
  if (!raw) {
    return;
  }

  const instances = Number.parseInt(raw, 10);
  if (Number.isFinite(instances) && instances > 1) {
    console.error(
      `INSTANCE_COUNT=${instances}. This API only works as a single replica: group ` +
        'membership lives in process memory and there is no Socket.IO adapter, so a ' +
        'group split across replicas misses its own events. Scale back to 1.'
    );
  }
}

// Without a Gemini key no worker runs: screens are still queued, and wait as
// pending for the first start that has one.
function startScreening(screening: ScreeningRepository): ScreeningWorker | null {
  try {
    return startScreeningWorker({ screening, client: createGeminiClient() });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`Screening is off: ${reason}. Queued screens stay pending.`);
    return null;
  }
}

async function bootstrap() {
  try {
    assertRequiredEnv();
    warnIfScaledOut();

    const db = await databaseService.connect();
    const prisma = databaseService.getPrisma();
    configurePassport(createUsersRepository(prisma));
    const screening = createScreeningRepository(prisma);
    const worker = startScreening(screening);
    const screens = { screening, queue: worker ?? IDLE_QUEUE };
    const app = new App(db, prisma, screens);

    // Mounted here, not in app.ts, because the pool and its limits belong to
    // databaseService. Express only dispatches the four-argument error handler
    // app.ts registers last when something threw, so a route added after
    // construction is still matched normally.
    app.app.get('/health/db', (_req: Request, res: Response) => {
      // Sampled before the probe below: our own query would take a free
      // connection and understate how close the pool is to saturation.
      const pool = databaseService.getPoolStats();

      db.query('SELECT 1', (err) => {
        if (err) {
          console.error('/health/db probe failed:', err);
          res.status(dbErrorStatus(err)).json({ status: 'error', pool });
          return;
        }

        // Anything queued means requests are already waiting on a connection,
        // so fail the check while the pool is still alive rather than report it
        // as healthy.
        const saturated = pool.queued > 0;
        res.status(saturated ? 503 : 200).json({
          status: saturated ? 'saturated' : 'ok',
          pool,
        });
      });
    });

    initializeSocketHandlers(app.io, db);

    const PORT = parseInt(process.env.BACKEND_PORT || '10000', 10);
    app.listen(PORT);

    // Not awaited: reading every class's PDFs must not hold up the healthcheck.
    // The worker starts after it, so it never fails a resume whose text is
    // still being extracted, and takes up any screens a restart left pending.
    // The default postings get their keywords first, and screens the
    // real-resume guard refused are queued again if it is off now, so both are
    // among those it takes up.
    void backfillPdfText(createPdfTextRepository(prisma))
      .then(() => fillDefaultKeywords(screens, DEFAULT_JOB_DESCRIPTIONS))
      .then(() => requeueRefused(screens, realResumesAllowed()))
      .then(() => worker?.wake());
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Log and keep serving rather than exit. Several controllers use callback-style
// db.query inside async methods, where a throw becomes an unhandled rejection,
// so exiting would let one bad query kill the API mid-class and drop every
// socket.
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// An uncaught exception genuinely leaves the process in an undefined state, so
// exiting is correct. Drain briefly first so in-flight responses can finish.
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception, shutting down in 5s:', error);
  setTimeout(() => process.exit(1), 5000).unref();
});

bootstrap();
