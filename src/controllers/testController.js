import TestService from '../services/TestService.js';

const testController = {
  createTest: async (req, res, next) => {
    try {
      if (!req.userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      const { title, description, duration, totalQuestions, questions } = req.body;

      if (!title || !duration || !totalQuestions) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const test = await TestService.createTest({
        title,
        description,
        duration,
        totalQuestions,
        questions,
        createdBy: req.userId
      });

      res.status(201).json(test);
    } catch (error) {
      next(error);
    }
  },

  getTest: async (req, res, next) => {
    try {
      const { testId } = req.params;
      const test = await TestService.getTest(testId);
      res.json(test);
    } catch (error) {
      next(error);
    }
  },

  updateTest: async (req, res, next) => {
    try {
      const { testId } = req.params;
      const test = await TestService.updateTest(testId, req.body);
      res.json(test);
    } catch (error) {
      next(error);
    }
  },

  deleteTest: async (req, res, next) => {
    try {
      const { testId } = req.params;
      const result = await TestService.deleteTest(testId);
      res.json(result);
    } catch (error) {
      next(error);
    }
  },

  listTests: async (req, res, next) => {
    try {
      if (!req.userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }
      const { page, limit } = req.query;
      const data = await TestService.listTests(req.userId, page, limit);
      res.json(data);
    } catch (error) {
      next(error);
    }
  }
};

export default testController;
