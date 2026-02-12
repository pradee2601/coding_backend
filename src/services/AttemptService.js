import { TestAttempt, Test, Question, Submission } from '../models/index.js';
import { PAGINATION } from '../config/constants.js';

/** Get max score for a test from question bank (by test.questions[].questionId) */
async function getMaxScoreForTest(testId) {
    const test = await Test.findById(testId).select('questions').lean();
    if (!test?.questions?.length) return 0;
    const questionIds = test.questions.map((q) => q.questionId).filter(Boolean);
    const docs = await Question.find({ _id: { $in: questionIds } }).select('points').lean();
    return docs.reduce((acc, q) => acc + (q.points ?? 10), 0);
}

class AttemptService {
    static async startAttempt(userId, testId, allowRetake = false) {
        // Check if test exists
        const test = await Test.findById(testId);
        if (!test) {
            throw new Error('Test not found');
        }

        // Check for existing attempt
        let attempt = await TestAttempt.findOne({ userId, testId, status: 'in-progress' });

        // If in-progress attempt exists, resume it
        if (attempt) {
            return attempt;
        }

        // Check for completed attempt
        const completedAttempt = await TestAttempt.findOne({ userId, testId, status: 'completed' });

        if (completedAttempt && !allowRetake) {
            throw new Error('You have already completed this test');
        }

        // Create new attempt (either first attempt or retake via new invite)
        attempt = new TestAttempt({
            userId,
            testId,
            startedAt: new Date(),
            status: 'in-progress'
        });

        await attempt.save();
        return attempt;
    }

    static async getAttempt(attemptId, userId) {
        const attempt = await TestAttempt.findOne({ _id: attemptId, userId })
            .populate('testId', 'title duration totalQuestions');

        if (!attempt) {
            throw new Error('Attempt not found');
        }
        return attempt;
    }

    // For candidates: list attempts with pagination
    static async getAttemptsForUser(userId, page = PAGINATION.DEFAULT_PAGE, limit = PAGINATION.DEFAULT_LIMIT) {
        const currentPage = Math.max(1, parseInt(page, 10) || PAGINATION.DEFAULT_PAGE);
        const safeLimit = Math.min(Math.max(1, parseInt(limit, 10) || PAGINATION.DEFAULT_LIMIT), PAGINATION.MAX_LIMIT);
        const skip = (currentPage - 1) * safeLimit;

        const [attempts, total] = await Promise.all([
            TestAttempt.find({ userId })
                .populate('testId', 'title description duration totalQuestions')
                .sort({ startedAt: -1 })
                .skip(skip)
                .limit(safeLimit)
                .lean(),
            TestAttempt.countDocuments({ userId })
        ]);

        return { attempts, total, page: currentPage, limit: safeLimit, totalPages: Math.ceil(total / safeLimit) };
    }

    static async submitTest(attemptId, userId) {
        const attempt = await TestAttempt.findOne({ _id: attemptId, userId });
        if (!attempt) {
            throw new Error('Attempt not found');
        }

        attempt.status = 'completed';
        attempt.completedAt = new Date();
        attempt.isCompleted = true;

        // Precompute score for scale (aggregate latest submission per question)
        const [subResult] = await Submission.aggregate([
            { $match: { attemptId: attempt._id } },
            { $sort: { submittedAt: -1 } },
            {
                $group: {
                    _id: '$questionId',
                    latestSubmission: { $first: '$$ROOT' }
                }
            },
            {
                $group: {
                    _id: null,
                    total: { $sum: { $ifNull: ['$latestSubmission.pointsEarned', 0] } }
                }
            }
        ]);

        const totalScore = subResult?.total ?? 0;
        const maxScore = await getMaxScoreForTest(attempt.testId);
        const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;

        attempt.score = totalScore;
        attempt.maxScore = maxScore;
        attempt.percentage = percentage;
        await attempt.save();
        return attempt;
    }

    static async getResults(attemptId, userId) {
        const attempt = await TestAttempt.findOne({ _id: attemptId, userId })
            .populate('testId', 'title totalQuestions duration questions');

        if (!attempt) {
            throw new Error('Attempt not found');
        }

        if (attempt.status !== 'completed') {
            return { status: attempt.status, message: 'Test is not yet completed.' };
        }

        // Use precomputed score when available (fast path for scale)
        let score = attempt.score;
        let maxScore = attempt.maxScore;
        let percentage = attempt.percentage;

        // Fetch all submissions sorted by latest first
        const submissions = await Submission.find({ attemptId })
            .populate('questionId', 'title type points')
            .sort({ submittedAt: -1 });

        // Deduplicate: keep only the latest submission per question
        const latestSubmissionsMap = new Map();
        for (const sub of submissions) {
            // Ensure we handle populated questionId correctly
            const qId = sub.questionId?._id?.toString() || String(sub.questionId);
            if (!latestSubmissionsMap.has(qId)) {
                latestSubmissionsMap.set(qId, sub);
            }
        }
        const uniqueSubmissions = Array.from(latestSubmissionsMap.values());

        const detailedResults = uniqueSubmissions.map(sub => ({
            question: sub.questionId?.title,
            type: sub.questionId?.type,
            isCorrect: sub.isCorrect,
            score: sub.pointsEarned,
            feedback: sub.aiEvaluation?.feedback,
            testCaseResults: sub.testCaseResults // Include test case details
        }));

        if (score == null || maxScore == null) {
            const questionIds = (attempt.testId.questions || []).map((q) => q.questionId).filter(Boolean);
            const questionDocs = questionIds.length > 0 ? await Question.find({ _id: { $in: questionIds } }).select('points') : [];
            maxScore = questionDocs.reduce((acc, q) => acc + (q.points ?? 10), 0) || uniqueSubmissions.reduce((acc, s) => acc + (s.questionId?.points ?? 10), 0);
            score = uniqueSubmissions.reduce((acc, s) => acc + (s.pointsEarned || 0), 0);
            percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
        }

        return {
            testTitle: attempt.testId.title,
            status: attempt.status,
            completedAt: attempt.completedAt,
            score,
            maxScore,
            percentage,
            details: detailedResults
        };
    }

    // For HR: get full results for a candidate attempt (test must be owned by HR)
    static async getResultsForHr(attemptId, hrUserId) {
        const attempt = await TestAttempt.findOne({ _id: attemptId })
            .populate('testId', 'title totalQuestions duration createdBy questions');

        if (!attempt) {
            throw new Error('Attempt not found');
        }
        if (String(attempt.testId.createdBy) !== String(hrUserId)) {
            throw new Error('Not authorized to view this attempt');
        }

        if (attempt.status !== 'completed') {
            return { testTitle: attempt.testId.title, status: attempt.status, message: 'Test is not yet completed.' };
        }

        let score = attempt.score;
        let maxScore = attempt.maxScore;
        let percentage = attempt.percentage;

        const submissions = await Submission.find({ attemptId }).populate('questionId', 'title type points');
        const detailedResults = submissions.map(sub => ({
            question: sub.questionId?.title,
            type: sub.questionId?.type,
            isCorrect: sub.isCorrect,
            score: sub.pointsEarned,
            feedback: sub.aiEvaluation?.feedback
        }));

        if (score == null || maxScore == null) {
            const questionIds = (attempt.testId.questions || []).map((q) => q.questionId).filter(Boolean);
            const questionDocs = questionIds.length > 0 ? await Question.find({ _id: { $in: questionIds } }).select('points') : [];
            maxScore = questionDocs.reduce((acc, q) => acc + (q.points ?? 10), 0) || submissions.reduce((acc, s) => acc + (s.questionId?.points ?? 10), 0);
            score = submissions.reduce((acc, s) => acc + (s.pointsEarned || 0), 0);
            percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
        }

        return {
            testTitle: attempt.testId.title,
            status: attempt.status,
            completedAt: attempt.completedAt,
            score,
            maxScore,
            percentage,
            details: detailedResults
        };
    }

    // For HR: list attempts for a test (paginated, no N+1 – uses precomputed score)
    static async getAttemptsForTest(testId, hrUserId, page = PAGINATION.DEFAULT_PAGE, limit = PAGINATION.DEFAULT_LIMIT) {
        const test = await Test.findById(testId).select('createdBy questions').lean();
        if (!test) throw new Error('Test not found');
        if (String(test.createdBy) !== String(hrUserId)) throw new Error('Not authorized to view attempts for this test');

        const currentPage = Math.max(1, parseInt(page, 10) || PAGINATION.DEFAULT_PAGE);
        const safeLimit = Math.min(Math.max(1, parseInt(limit, 10) || PAGINATION.DEFAULT_LIMIT), PAGINATION.MAX_LIMIT);
        const skip = (currentPage - 1) * safeLimit;

        const [attempts, total] = await Promise.all([
            TestAttempt.find({ testId })
                .populate('userId', 'firstName lastName email')
                .sort({ startedAt: -1 })
                .skip(skip)
                .limit(safeLimit)
                .lean(),
            TestAttempt.countDocuments({ testId })
        ]);

        const maxScoreDefault = await getMaxScoreForTest(testId);

        const results = attempts.map((a) => {
            const m = a.maxScore ?? maxScoreDefault;
            const s = a.score ?? 0;
            return {
                attemptId: a._id,
                candidate: a.userId ? { id: a.userId._id, firstName: a.userId.firstName, lastName: a.userId.lastName, email: a.userId.email } : null,
                status: a.status,
                isCompleted: a.isCompleted,
                startedAt: a.startedAt,
                completedAt: a.completedAt,
                score: s,
                maxScore: m,
                percentage: a.percentage ?? (m > 0 ? Math.round((s / m) * 100) : 0)
            };
        });

        return { attempts: results, total, page: currentPage, limit: safeLimit, totalPages: Math.ceil(total / safeLimit) };
    }

    // For HR: list attempts for test + candidate (paginated, precomputed score)
    static async getAttemptsForTestAndCandidate(testId, candidateId, hrUserId, page = PAGINATION.DEFAULT_PAGE, limit = PAGINATION.DEFAULT_LIMIT) {
        const test = await Test.findById(testId).select('createdBy').lean();
        if (!test) throw new Error('Test not found');
        if (String(test.createdBy) !== String(hrUserId)) throw new Error('Not authorized to view attempts for this test');

        const currentPage = Math.max(1, parseInt(page, 10) || PAGINATION.DEFAULT_PAGE);
        const safeLimit = Math.min(Math.max(1, parseInt(limit, 10) || PAGINATION.DEFAULT_LIMIT), PAGINATION.MAX_LIMIT);
        const skip = (currentPage - 1) * safeLimit;

        const [attempts, total] = await Promise.all([
            TestAttempt.find({ testId, userId: candidateId })
                .populate('userId', 'firstName lastName email')
                .sort({ startedAt: -1 })
                .skip(skip)
                .limit(safeLimit)
                .lean(),
            TestAttempt.countDocuments({ testId, userId: candidateId })
        ]);

        const maxScoreDefault = await getMaxScoreForTest(testId);

        const results = attempts.map((a) => {
            const m = a.maxScore ?? maxScoreDefault;
            const s = a.score ?? 0;
            return {
                attemptId: a._id,
                candidate: a.userId ? { id: a.userId._id, firstName: a.userId.firstName, lastName: a.userId.lastName, email: a.userId.email } : null,
                status: a.status,
                isCompleted: a.isCompleted,
                startedAt: a.startedAt,
                completedAt: a.completedAt,
                score: s,
                maxScore: m,
                percentage: a.percentage ?? (m > 0 ? Math.round((s / m) * 100) : 0)
            };
        });

        return { attempts: results, total, page: currentPage, limit: safeLimit, totalPages: Math.ceil(total / safeLimit) };
    }
}

export default AttemptService;
