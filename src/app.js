import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import authController from './controllers/authController.js';
import testController from './controllers/testController.js';
import inviteController from './controllers/inviteController.js';
import attemptController from './controllers/attemptController.js';
import submissionController from './controllers/submissionController.js';
import questionController from './controllers/questionController.js';
import debugController from './controllers/debugController.js';
import { authMiddleware, requireRole } from './middleware/auth.js';
import errorHandler from './middleware/errorHandler.js';
import rateLimiter from './middleware/rateLimiter.js';

const createApp = () => {
  const app = express();

  // Security and compression middleware
  app.use(helmet());
  app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true
  }));
  app.use(compression());

  // Request logging
  app.use((req, res, next) => {
    console.log(`${req.method} ${req.path}`);
    next();
  });

  // Parsing middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // Rate limiting
  app.use(rateLimiter({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
    keyGenerator: (req) => req.ip || 'unknown'
  }));

  // Health check
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Debug routes (dev only)
  app.get('/api/debug/redis/ping', debugController.redisPing);

  // Auth routes
  app.post('/api/auth/signup', authController.signup);
  app.post('/api/auth/login', authController.login);
  app.post('/api/auth/google', authController.googleLogin);
  app.post('/api/auth/refresh', authController.refreshToken);
  app.post('/api/auth/logout', authMiddleware, authController.logout);
  app.get('/api/auth/verify', authMiddleware, authController.verify);

  // Test routes
  app.post('/api/tests', authMiddleware, requireRole(['hr']), testController.createTest);
  app.get('/api/tests/:testId', authMiddleware, testController.getTest);
  app.put('/api/tests/:testId', authMiddleware, requireRole(['hr']), testController.updateTest);
  app.delete('/api/tests/:testId', authMiddleware, requireRole(['hr']), testController.deleteTest);
  app.get('/api/tests', authMiddleware, requireRole(['hr']), testController.listTests);

  // Question routes used by HR test builder
  app.get('/api/tags', questionController.getAllTags);
  app.get('/api/titles', questionController.getAllTitles);

  // Invite routes
  app.post('/api/invites/generate', authMiddleware, requireRole(['hr']), inviteController.sendInvites);
  app.post('/api/invites/verify', inviteController.validateInvite);

  // Attempt routes
  app.get('/api/attempts', authMiddleware, attemptController.getUserAttempts);
  app.post('/api/attempts/start', authMiddleware, attemptController.startAttempt);
  app.get('/api/attempts/:attemptId', authMiddleware, attemptController.getAttempt);
  app.get('/api/attempts/:attemptId/results', authMiddleware, attemptController.getResults);
  app.get('/api/hr/attempts/:attemptId/results', authMiddleware, requireRole(['hr']), attemptController.getResultsForHr);
  app.post('/api/attempts/:attemptId/submit', authMiddleware, attemptController.submitTest);
  app.get('/api/hr/tests/:testId/attempts', authMiddleware, requireRole(['hr']), attemptController.getAttemptsForTest);
  app.get('/api/hr/tests/:testId/candidates/:candidateId/attempts', authMiddleware, requireRole(['hr']), attemptController.getAttemptsForTestAndCandidate);
  app.post('/api/attempts/:attemptId/titles/:questionId/submit', authMiddleware, submissionController.submitAnswer);
  app.post('/api/attempts/:attemptId/titles/:questionId/run', authMiddleware, submissionController.runCode);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  // Error handler (must be last)
  app.use(errorHandler);

  return app;
};

export default createApp;
