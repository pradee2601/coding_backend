import { Test, Question } from '../models/index.js';
import redisClient from '../config/redis.js';
import { PAGINATION, CACHE_TTL } from '../config/constants.js';

class TestService {
  static async createTest(payload) {
    const { title, description, duration, totalQuestions, createdBy, questions } = payload;

    const test = new Test({
      title,
      description,
      duration,
      totalQuestions,
      createdBy,
      questions: questions || []
    });

    await test.save();

    console.log(`Test created: ${test._id}`);

    try {
      await redisClient.del(`tests:list:${createdBy}`);
    } catch (error) {
      console.warn('Cache invalidation failed:', error.message);
    }

    return test;
  }

  static async getTest(testId) {
    const cacheKey = `test:${testId}`;

    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (error) {
      console.warn('Cache retrieval failed:', error.message);
    }

    const test = await Test.findById(testId)
      .populate('createdBy', 'email firstName lastName')
      .populate('questions.questionId')
      .lean();

    if (!test) {
      throw new Error('Test not found');
    }

    try {
      await redisClient.setEx(cacheKey, CACHE_TTL.DEFAULT, JSON.stringify(test));
    } catch (error) {
      console.warn('Cache set failed:', error.message);
    }

    return test;
  }

  static async updateTest(testId, payload) {
    const test = await Test.findByIdAndUpdate(testId, payload, { new: true }).lean();

    if (!test) {
      throw new Error('Test not found');
    }

    try {
      await redisClient.del(`test:${testId}`);
    } catch (error) {
      console.warn('Cache invalidation failed:', error.message);
    }

    console.log(`Test updated: ${testId}`);

    return test;
  }

  static async deleteTest(testId) {
    const test = await Test.findByIdAndUpdate(testId, { deletedAt: new Date() }).lean();

    if (!test) {
      throw new Error('Test not found');
    }

    try {
      await redisClient.del(`test:${testId}`);
    } catch (error) {
      console.warn('Cache invalidation failed:', error.message);
    }

    console.log(`Test deleted: ${testId}`);

    return { success: true };
  }

  static async listTests(createdBy, page = PAGINATION.DEFAULT_PAGE, limit = PAGINATION.DEFAULT_LIMIT) {
    const currentPage = Math.max(1, parseInt(page, 10) || PAGINATION.DEFAULT_PAGE);
    const safeLimit = Math.min(Math.max(1, parseInt(limit, 10) || PAGINATION.DEFAULT_LIMIT), PAGINATION.MAX_LIMIT);
    const skip = (currentPage - 1) * safeLimit;
    const isDefaultPage = currentPage === 1 && safeLimit === PAGINATION.DEFAULT_LIMIT;
    const cacheKey = `tests:list:${createdBy}`;

    if (isDefaultPage) {
      try {
        const cached = await redisClient.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch (error) {
        console.warn('Cache retrieval failed:', error.message);
      }
    }

    const [tests, total] = await Promise.all([
      Test.find({ createdBy, deletedAt: null })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Test.countDocuments({ createdBy, deletedAt: null })
    ]);

    const result = { tests, total, page: currentPage, limit: safeLimit, totalPages: Math.ceil(total / safeLimit) };
    if (isDefaultPage) {
      try {
        await redisClient.setEx(cacheKey, CACHE_TTL.DEFAULT, JSON.stringify(result));
      } catch (error) {
        console.warn('Cache set failed:', error.message);
      }
    }
    return result;
  }
}

export default TestService;
