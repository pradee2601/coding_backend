import axios from 'axios';
import SubmissionService from '../services/SubmissionService.js';
import { Question, TestAttempt } from '../models/index.js';

const mapLanguageForApi = (lang) => {
    if (!lang) return 'javascript';
    switch (lang.toLowerCase()) {
        case 'c++':
            return 'cpp';
        default:
            return lang.toLowerCase();
    }
};

// --- Helpers to auto-generate functionCall when not stored in DB ---

const extractFunctionName = (template = '', lang = 'javascript') => {
    if (!template) return 'solution';

    if (lang === 'javascript') {
        const m = template.match(/function\s+([A-Za-z_]\w*)\s*\(/);
        if (m) return m[1];
    }

    if (lang === 'python') {
        const m = template.match(/def\s+([A-Za-z_]\w*)\s*\(/);
        if (m) return m[1];
    }

    // Java / C / C++: take the last identifier before '('
    const matches = template.match(/([A-Za-z_][A-Za-z0-9_]*)\s*\(/g);
    if (matches && matches.length) {
        const last = matches[matches.length - 1];
        return last.replace('(', '').trim();
    }

    return 'solution';
};

const buildArgsFromInput = (input = '') => {
    let raw = input.trim();

    // Strip outer parentheses: ("John", 25, "Team A") -> "John", 25, "Team A"
    if (/^\(.*\)$/.test(raw)) {
        raw = raw.slice(1, -1).trim();
    }

    // Named form: a = 5, b = 3 -> 5, 3
    if (raw.includes('=')) {
        return raw
            .split(',')
            .map((part) => {
                const pieces = part.split('=');
                return (pieces[1] || '').trim();
            })
            .join(', ');
    }

    return raw;
};

const generateFunctionCall = (lang, template, input) => {
    const language = mapLanguageForApi(lang);
    const funcName = extractFunctionName(template, language);
    const args = buildArgsFromInput(input);

    switch (language) {
        case 'javascript':
            return `console.log(${funcName}(${args}));`;
        case 'python':
            return `print(${funcName}(${args}))`;
        case 'java':
            return `System.out.println(${funcName}(${args}));`;
        case 'cpp':
            return `std::cout << ${funcName}(${args}) << std::endl;`;
        case 'c':
            return `${funcName}(${args});`;
        default:
            return '';
    }
};

const submissionController = {
    submitAnswer: async (req, res, next) => {
        try {
            const { attemptId, questionId } = req.params;
            const { code, language, selectedOption, lastRunResult } = req.body;
console.log(code, language, selectedOption, lastRunResult);
            if (!attemptId || !questionId) {
                return res.status(400).json({ error: 'Missing attemptId or questionId' });
            }

            const result = await SubmissionService.submitAnswer(
                req.userId,
                attemptId,
                questionId,
                {
                    code,
                    language,
                    selectedOption,
                    lastRunResult
                }
            );
console.log(result);
            res.status(201).json(result);
        } catch (error) {
            next(error);
        }
    },

    // Run code against test cases without creating a persistent Submission (for "Run Tests" button)
    runCode: async (req, res, next) => {
        try {
            const { attemptId, questionId } = req.params;
            const { code, language, testCases } = req.body;

            if (!attemptId || !questionId) {
                return res.status(400).json({ error: 'Missing attemptId or questionId' });
            }

            if (!code) {
                return res.status(400).json({ error: 'Code is required' });
            }

            // Ensure attempt belongs to user and is in progress
            const attempt = await TestAttempt.findOne({
                _id: attemptId,
                userId: req.userId,
                status: 'in-progress'
            });

            if (!attempt) {
                return res.status(400).json({ error: 'Invalid or finished test attempt' });
            }

            const question = await Question.findById(questionId);
            if (!question) {
                return res.status(404).json({ error: 'Question not found' });
            }

            const langKey = mapLanguageForApi(language);
            const fnTemplate = question.functionTemplate?.[langKey];

            // If custom testCases are provided in the request body, use them directly.
            // Otherwise, fall back to the question's stored testCases and auto-generate functionCall.
            const apiTestCases = (Array.isArray(testCases) && testCases.length
                ? testCases
                : question.testCases || []
            ).map((tc) => {
                // When using DB test cases, respect per-language functionCall and auto-generate if empty.
                // When using custom test cases, we assume caller has already provided the correct functionCall.
                const existingCall = tc.functionCall?.[langKey];
                const generatedCall =
                    existingCall && typeof existingCall === 'string' && existingCall.trim()
                        ? existingCall
                        : !Array.isArray(testCases) || !testCases.length
                            ? generateFunctionCall(langKey, fnTemplate, tc.input)
                            : existingCall || '';

                return {
                    input: tc.input,
                    expectedOutput: tc.expectedOutput,
                    functionCall: tc.functionCall
                        ? {
                              ...tc.functionCall,
                              ...(generatedCall ? { [langKey]: generatedCall } : {})
                          }
                        : generatedCall
                        ? { [langKey]: generatedCall }
                        : {},
                    explanation: tc.explanation || '',
                    isHidden: tc.isHidden || false,
                    iserrorhandling: tc.isErrorHandling || tc.iserrorhandling || false
                };
            });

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
                // Just forward the compiler response to the frontend
                return res.json(response.data);
            } catch (err) {
                console.error('Compiler runCode error:', err.message);
                return res.status(500).json({ error: 'Failed to run code against test cases' });
            }
        } catch (error) {
            next(error);
        }
    }
};

export default submissionController;
