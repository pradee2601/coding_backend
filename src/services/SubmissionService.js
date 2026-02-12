import { Submission, TestAttempt, Question } from '../models/index.js';
import { codeExecutionQueue } from '../config/queues.js';

class SubmissionService {
    static async submitAnswer(userId, attemptId, questionId, payload) {
        const { code, language, selectedOption, lastRunResult } = payload;

        // Check if attempt is valid
        const attempt = await TestAttempt.findOne({ _id: attemptId, userId, status: 'in-progress' });
        if (!attempt) {
            throw new Error('Invalid or finished test attempt');
        }

        const question = await Question.findById(questionId);
        if (!question) {
            throw new Error('Question not found');
        }

        // Create Submission Record
        const submission = new Submission({
            attemptId,
            questionId,
            answer: code || String(selectedOption),
            language: language || null,
            submittedAt: new Date()
        });

        // If the frontend provided lastRunResult (from /run), persist those results directly,
        // regardless of the question.type. This guarantees we don't lose already-computed results.
        const resultsFromClient =
            lastRunResult && Array.isArray(lastRunResult.results)
                ? lastRunResult.results
                : null;

        if (resultsFromClient && resultsFromClient.length > 0) {
            const mappedResults = [];
            let passedCount = 0;

            for (const r of resultsFromClient) {
                const passed = Boolean(r.passed);
                if (passed) passedCount++;

                // Try to normalize execution time from strings like "12.3 ms"
                let executionTime = undefined;
                const rawTime =
                    r.executionTime ||
                    r.performance?.executionTime ||
                    r.performance?.duration;
                if (typeof rawTime === 'number') {
                    executionTime = rawTime;
                } else if (typeof rawTime === 'string') {
                    const numeric = parseFloat(rawTime);
                    if (!Number.isNaN(numeric)) {
                        executionTime = numeric;
                    }
                }

                const output =
                    r.achievedOutput ??
                    r.output ??
                    r.actualOutput ??
                    r.actual ??
                    '';

                mappedResults.push({
                    input: r.input ?? '',
                    expected: String(r.expectedOutput ?? ''),
                    actual: r.error ? String(r.error) : String(output),
                    passed,
                    error: r.error ? String(r.error) : undefined,
                    executionTime
                });
            }

            submission.testCaseResults = mappedResults;

            const totalTests = mappedResults.length;
            const isCorrect = totalTests > 0 && passedCount === totalTests;

            submission.isCorrect = isCorrect;
            submission.pointsEarned =
                totalTests > 0
                    ? isCorrect
                        ? question.points
                        : Math.round((passedCount / totalTests) * question.points)
                    : 0;

            // Simple AI-style evaluation using percentages
            submission.aiEvaluation = {
                score: totalTests > 0 ? (passedCount / totalTests) * 100 : 0,
                feedback: isCorrect
                    ? 'Great job! All test cases passed.'
                    : `Passed ${passedCount}/${totalTests} test cases.`,
                evaluatedAt: new Date()
            };

            await submission.save();

            return {
                submissionId: submission._id,
                status: 'graded',
                isCorrect,
                testCaseResults: submission.testCaseResults
            };
        }

        // If Coding Question (but no lastRunResult), push to async worker
        if (question.type === 'code') {
            const testCases = question.testCases;

            if (!testCases || testCases.length === 0) {
                console.warn(`No test cases found for question ${questionId}`);
            }

            await submission.save();

            await codeExecutionQueue.add('execute-code', {
                submissionId: submission._id,
                language,
                code,
                testCases
            });

            return {
                submissionId: submission._id,
                status: 'queued',
                message: 'Code execution started'
            };
        }

        // Non-code questions: save immediately
        await submission.save();

        // If MCQ Question
        if (question.type === 'multiple-choice') {
            const isCorrect = String(selectedOption) === String(question.correctAnswer);
            submission.isCorrect = isCorrect;
            submission.pointsEarned = isCorrect ? question.points : 0;
            await submission.save();

            return {
                submissionId: submission._id,
                status: 'graded',
                isCorrect
            };
        }

        return submission;
    }
}

export default SubmissionService;
