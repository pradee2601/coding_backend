import AttemptService from '../services/AttemptService.js';

const attemptController = {
    startAttempt: async (req, res, next) => {
        try {
            const { testId } = req.body;
            if (!testId) {
                return res.status(400).json({ error: 'Test ID is required' });
            }

            const attempt = await AttemptService.startAttempt(req.userId, testId);
            res.status(201).json(attempt);
        } catch (error) {
            next(error);
        }
    },

    getAttempt: async (req, res, next) => {
        try {
            const { attemptId } = req.params;
            const attempt = await AttemptService.getAttempt(attemptId, req.userId);
            res.json(attempt);
        } catch (error) {
            next(error);
        }
    },

    // Candidate: list attempts with pagination (?page=1&limit=20)
    getUserAttempts: async (req, res, next) => {
        try {
            const { page, limit } = req.query;
            const data = await AttemptService.getAttemptsForUser(req.userId, page, limit);
            res.json(data);
        } catch (error) {
            next(error);
        }
    },

    submitTest: async (req, res, next) => {
        try {
            const { attemptId } = req.params;
            const attempt = await AttemptService.submitTest(attemptId, req.userId);
            res.json(attempt);
        } catch (error) {
            next(error);
        }
    },

    getResults: async (req, res, next) => {
        try {
            const { attemptId } = req.params;
            const results = await AttemptService.getResults(attemptId, req.userId);
            res.json(results);
        } catch (error) {
            next(error);
        }
    },

    // HR-only: get full results for a candidate attempt
    getResultsForHr: async (req, res, next) => {
        try {
            const { attemptId } = req.params;
            const results = await AttemptService.getResultsForHr(attemptId, req.userId);
            res.json(results);
        } catch (error) {
            next(error);
        }
    },

  // HR-only: list attempts for a test (?page=1&limit=20)
  getAttemptsForTest: async (req, res, next) => {
    try {
      const { testId } = req.params;
      const { page, limit } = req.query;
      const data = await AttemptService.getAttemptsForTest(testId, req.userId, page, limit);
      res.json(data);
    } catch (error) {
      next(error);
    }
  },

  // HR-only: list attempts for test + candidate (?page=1&limit=20)
  getAttemptsForTestAndCandidate: async (req, res, next) => {
    try {
      const { testId, candidateId } = req.params;
      const { page, limit } = req.query;
      const data = await AttemptService.getAttemptsForTestAndCandidate(testId, candidateId, req.userId, page, limit);
      res.json(data);
    } catch (error) {
      next(error);
    }
  }
};

export default attemptController;
