import express, { Application, NextFunction, Request, Response } from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import session from 'express-session';
import passport from 'passport';
import { Server as SocketIOServer } from 'socket.io';
import { createServer, Server as HTTPServer } from 'http';
import MySQLStore from 'express-mysql-session';
import { Pool } from 'mysql2';
import { PrismaDb } from './config/database';
import { Screens } from './config/screeningQueue';
import { requireAdmin } from './middleware/auth.middleware';

import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import resumeRoutes from './routes/resume.routes';
import resumePdfRoutes from './routes/resume-pdf.routes';
import interviewRoutes from './routes/interview.routes';
import jobRoutes from './routes/job.routes';
import groupRoutes from './routes/group.routes';
import classRoutes from './routes/class.routes';
import moderatorRoutes from './routes/moderator.routes';
import noteRoutes from './routes/note.routes';
import offerRoutes from './routes/offer.routes';
import progressRoutes from './routes/progress.routes';
import candidateRoutes from './routes/candidate.routes';
import uploadRoutes, { uploadedFileRoutes } from './routes/upload.routes';
import csvRoutes from './routes/csv.routes';
import deleteRoutes from './routes/delete.routes';
import factsRoutes from './routes/facts.routes';
import sessionRoutes from './routes/session.routes';
import screeningRoutes from './routes/screening.routes';
import stepResetRoutes from './routes/stepReset.routes';
import debriefRoutes from './routes/debrief.routes';
import voteRoutes from './routes/vote.routes';

const routeCallCount: Record<string, number> = {};
const routeCallTimestamps: Record<string, number[]> = {};

export class App {
  public app: Application;
  public server: HTTPServer;
  public io: SocketIOServer;
  private sessionStore?: session.Store;

  constructor(
    private db: Pool,
    private prisma: PrismaDb,
    private screens: Screens
  ) {
    this.app = express();
    this.server = createServer(this.app);
    this.io = new SocketIOServer(this.server, {
      cors: {
        origin: process.env.REACT_APP_FRONT_URL,
        credentials: true,
      },
    });

    this.initializeMiddleware();
    this.initializeRoutes();
  }

  private initializeMiddleware(): void {
    this.app.set('trust proxy', 1);

    this.app.use(
      cors({
        origin: process.env.REACT_APP_FRONT_URL,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
      })
    );

    const url = new URL(process.env.DATABASE_URL!);
    const SessionStore = MySQLStore(session);
    this.sessionStore = new SessionStore({
      host: url.hostname,
      port: parseInt(url.port) || 3306,
      user: url.username,
      password: url.password,
      database: url.pathname.slice(1),
    });

    // Cross-site cookies need Secure, which browsers only honour over https.
    // Local http development sets COOKIE_SECURE=false; deployments leave it unset.
    const cookieSecure = process.env.COOKIE_SECURE !== 'false';

    const sessionMiddleware = session({
      secret: process.env.SESSION_SECRET!,
      resave: false,
      // Otherwise every anonymous request, including each Socket.IO handshake,
      // writes a session row. The OAuth flow still gets one, because passport
      // writes its state into the session, which marks it modified.
      saveUninitialized: false,
      store: this.sessionStore,
      cookie: {
        secure: cookieSecure,
        httpOnly: true,
        sameSite: cookieSecure ? 'none' : 'lax',
        maxAge: 24 * 60 * 60 * 1000,
      },
    });

    this.app.use(sessionMiddleware);

    this.app.use(bodyParser.json());
    this.app.use(bodyParser.urlencoded({ extended: true }));

    this.app.use(passport.initialize());
    this.app.use(passport.session());

    // Run the same three on the Socket.IO handshake, so a socket knows who
    // opened it. Engine-level middleware sees the handshake request, which
    // carries the same cookie the HTTP routes authenticate with.
    this.io.engine.use(sessionMiddleware);
    this.io.engine.use(passport.initialize());
    this.io.engine.use(passport.session());

    this.app.use((req, res, next) => {
      const route = `${req.method} ${req.path}`;

      if (!routeCallCount[route]) {
        routeCallCount[route] = 0;
        routeCallTimestamps[route] = [];
      }
      routeCallCount[route]++;

      // Keep only the last hour, so a multi-hour class does not leak memory or
      // slow /stats down.
      const now = Date.now();
      const cutoff = now - 3600_000;
      const stamps = routeCallTimestamps[route];
      stamps.push(now);
      if (stamps.length > 64 && stamps[0] < cutoff) {
        routeCallTimestamps[route] = stamps.filter((t) => t >= cutoff);
      }

      const recentCalls = routeCallTimestamps[route].filter(
        (timestamp) => Date.now() - timestamp < 60000
      );

      if (recentCalls.length > 50) {
        console.warn(`WARNING: ${route} called ${recentCalls.length} times in the last minute!`);
      }

      next();
    });
  }

  private initializeRoutes(): void {
    this.app.get('/', (req, res) => {
      res.send('NUHire API is running');
    });

    this.app.get('/health', (req, res) => {
      res.json({ status: 'ok', port: process.env.BACKEND_PORT });
    });

    // Admin only: this exposes the full route map and call volumes.
    this.app.get('/stats', requireAdmin, (req, res) => {
      const stats = Object.entries(routeCallCount)
        .map(([route, count]) => {
          const timestamps = routeCallTimestamps[route];
          const lastMinute = timestamps.filter((t) => Date.now() - t < 60000).length;
          const lastHour = timestamps.filter((t) => Date.now() - t < 3600000).length;

          return {
            route,
            totalCalls: count,
            callsLastMinute: lastMinute,
            callsLastHour: lastHour,
            lastCall: new Date(timestamps[timestamps.length - 1]).toISOString(),
          };
        })
        .sort((a, b) => b.totalCalls - a.totalCalls);

      res.json({
        stats,
        topRoutes: stats.slice(0, 10),
        warnings: stats.filter((s) => s.callsLastMinute > 50),
      });
    });

    // API routes
    this.app.use('/auth', authRoutes(this.prisma));
    this.app.use('/users', userRoutes(this.db, this.io));
    this.app.use('/resume', resumeRoutes(this.db, this.prisma, this.io, this.screens));
    this.app.use('/resume_pdf', resumePdfRoutes(this.db, this.prisma, this.io, this.screens));
    this.app.use('/interview', interviewRoutes(this.db, this.prisma, this.io));
    this.app.use('/jobs', jobRoutes(this.db, this.prisma, this.io, this.screens));
    this.app.use('/groups', groupRoutes(this.db, this.prisma, this.io));
    this.app.use('/classes', classRoutes(this.db, this.prisma, this.io));
    this.app.use('/moderator', moderatorRoutes(this.db, this.prisma));
    this.app.use('/notes', noteRoutes(this.prisma));
    this.app.use('/offers', offerRoutes(this.db, this.prisma));
    this.app.use('/votes', voteRoutes(this.db, this.prisma, this.io));
    this.app.use('/progress', progressRoutes(this.db, this.io));
    this.app.use('/candidates', candidateRoutes(this.db));
    this.app.use('/upload', uploadRoutes());
    // Authenticated and served as bytes, so resumes are not public and an
    // uploaded .html cannot run as script on this origin (SEC-9).
    this.app.use('/uploads', uploadedFileRoutes());
    this.app.use('/csv', csvRoutes(this.db, this.io));
    this.app.use('/facts', factsRoutes(this.prisma, this.io));
    this.app.use('/sessions', sessionRoutes(this.prisma));
    this.app.use('/screening', screeningRoutes(this.prisma, this.screens));
    this.app.use('/step-reset', stepResetRoutes(this.prisma, this.io));
    this.app.use('/debrief', debriefRoutes(this.prisma));
    this.app.use('/delete', deleteRoutes(this.db, this.io, this.screens));

    // Last, so a throw inside a route gets a 500 instead of a hanging request.
    // Express only treats a handler as an error handler when it has all four
    // parameters, so keep the unused one.
    this.app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
      console.error(`Unhandled error on ${req.method} ${req.path}:`, err);
      if (res.headersSent) return;
      res.status(500).json({ error: 'Internal server error' });
    });
  }

  public listen(port: number): void {
    this.server.listen(port, () => {
      console.info(`Server running`);
    });
  }
}
