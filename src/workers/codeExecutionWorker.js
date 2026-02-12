import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import axios from 'axios';
import { Submission } from '../models/index.js';

// Only create Redis connection if REDIS_HOST is provided
let connection = null;
let codeExecutionWorker = null;

if (process.env.REDIS_HOST) {
  connection = new IORedis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null
  });
} else if (process.env.REDIS_URL) {
  // Support Upstash URL format
  connection = new IORedis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
    tls: process.env.REDIS_URL.startsWith('rediss://') ? {} : undefined
  });
}

// Normalize language names between frontend, our DB, and the compiler API
const mapLanguageForApi = (lang) => {
    if (!lang) return 'javascript';
    switch (lang.toLowerCase()) {
        case 'c++':
            return 'cpp';
        default:
            return lang.toLowerCase();
    }
};

// Worker processing function
const processCodeExecution = async (job) => {
    console.log(`[CODE WORKER] Processing submission ${job.id}`);
    const { submissionId, language, code, testCases } = job.data;

    try {
        // Build payload in the format expected by Milai Compiler `/testcase/execute`
        // https://apicompiler.milai.ai:444/testcase/execute
        const apiTestCases = (testCases || []).map((tc) => ({
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            functionCall: tc.functionCall || {},
            explanation: tc.explanation || '',
            isHidden: tc.isHidden || false,
            // Support both camelCase in our schema and potential legacy "iserrorhandling"
            iserrorhandling: tc.isErrorHandling || tc.iserrorhandling || false
        }));

        let apiResults = [];

        try {
            const response = await axios.post(
                `${process.env.COMPILER_API_URL}/testcase/execute`,
                {
                    code,
                    language: mapLanguageForApi(language),
                    testCases: apiTestCases
                },
                {
                    headers: {
                        Authorization: `Bearer ${process.env.COMPILER_AUTH_TOKEN}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 15000
                }
            );

            // Flexible parsing in case the API wraps results differently
            apiResults = response.data?.results || response.data?.testResults || [];
        } catch (err) {
            console.error('Compiler API Error:', err.message);
            // We will mark all test cases as failed below
        }

        const results = [];
        let passedCount = 0;

        // Normalize results per test case
        for (let idx = 0; idx < testCases.length; idx++) {
            const testCase = testCases[idx];
            const apiRes = apiResults[idx] || {};

            const output =
                (
                    apiRes.achievedOutput ??
                    apiRes.output ??
                    apiRes.actualOutput ??
                    apiRes.actual ??
                    ''
                )
                    .toString()
                    .trim();
            const error = apiRes.error || null;

            const expected = String(testCase.expectedOutput);
            const passed =
                apiRes.passed !== undefined ? Boolean(apiRes.passed) : output === expected;

            if (passed) passedCount++;

            results.push({
                input: testCase.input,
                expected,
                actual: error ? error : output,
                passed,
                error: error || undefined
            });
        }

        // Update Submission Record
        const submission = await Submission.findById(submissionId);
        if (!submission) throw new Error('Submission not found');

        const totalTests = results.length;
        const isCorrect = totalTests > 0 && passedCount === totalTests;

        // Calculate Score (Simple logic: 10 pts for all correct)
        // We should probably fetch the Question to look up 'points' value, 
        // but for now we assume max 10.
        const score = isCorrect ? 10 : Math.round((passedCount / totalTests) * 10);

        submission.pointsEarned = score;
        submission.isCorrect = isCorrect;
        submission.testCaseResults = results;
        submission.aiEvaluation = {
            score: (passedCount / totalTests) * 100,
            feedback: isCorrect ? 'Great job! All test cases passed.' : `Passed ${passedCount}/${totalTests} test cases. Check edge cases.`,
            evaluatedAt: new Date()
        };

        await submission.save();

        console.log(`[CODE WORKER] Submission ${submissionId} processed. Score: ${passedCount}/${totalTests}`);
        return { success: true, submissionId };

    } catch (error) {
        console.error(`[CODE WORKER] Failed submission ${submissionId}:`, error);
        throw error;
    }
};

// Only create worker if Redis is available
if (connection) {
  codeExecutionWorker = new Worker('codeExecutionQueue', processCodeExecution, { connection });

  codeExecutionWorker.on('completed', (job) => {
      console.log(`[CODE WORKER] Job ${job.id} completed!`);
  });

  codeExecutionWorker.on('failed', (job, err) => {
      console.error(`[CODE WORKER] Job ${job.id} failed with ${err.message}`);
  });

  console.log('[CODE WORKER] Redis connected - Code execution worker active');
} else {
  console.log('[CODE WORKER] ⚠️ Redis not available - Code execution worker disabled (synchronous execution only)');
}

export { codeExecutionWorker, processCodeExecution };
