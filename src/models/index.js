/**
 * Multi-Cluster Models
 * Models are registered on all MongoDB connections
 * Usage: import { getUserModel } from './index.js'
 *        const User = getUserModel('write');
 *        const user = await User.findOne(...);
 */

import mongoose from 'mongoose';
import { connections } from '../config/mongodbClusters.js';

// User Schema
const userSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    passwordHash: { type: String, required: true },
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    role: { type: String, enum: ['hr', 'candidate', 'admin'], default: 'candidate' },
    isActive: { type: Boolean, default: true },
    googleId: { type: String, sparse: true, unique: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
    deletedAt: Date
});

// Test Schema
const testSchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String, default: '' },
    duration: { type: Number, required: true, default: 60 },
    totalQuestions: { type: Number, required: true },
    isPublished: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    questions: [{
        questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
        timeLimit: { type: Number, required: true, default: 10 }
    }],
    createdAt: { type: Date, default: Date.now, index: true },
    updatedAt: { type: Date, default: Date.now },
    deletedAt: Date
}, { collection: 'tests' });

// Question Schema
const questionSchema = new mongoose.Schema({
    testId: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    title: { type: String, required: true },
    description: String,
    type: { type: String, enum: ['multiple-choice', 'code', 'essay'], required: true },
    slug: String,
    difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], default: 'Easy' },
    points: { type: Number, default: 10 },
    options: [String],
    correctAnswer: String,
    functionTemplate: {
        python: String,
        java: String,
        cpp: String,
        c: String,
        javascript: String
    },
    testCases: [{
        input: String,
        expectedOutput: String,
        explanation: String,
        functionCall: {
            python: String,
            java: String,
            cpp: String,
            c: String,
            javascript: String
        },
        isHidden: { type: Boolean, default: false },
        isErrorHandling: { type: Boolean, default: false }
    }],
    examples: [{
        input: String,
        output: String,
        explanation: String
    }],
    hints: [String],
    tags: [{ type: String }],
    timeLimit: { type: Number, default: 2 },
    memoryLimit: { type: Number, default: 256 },
    orderIndex: Number,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
}, { collection: 'question_bank' });

// Test Attempt Schema
const testAttemptSchema = new mongoose.Schema({
    testId: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    startedAt: { type: Date, default: Date.now },
    completedAt: Date,
    score: { type: Number, default: null },
    maxScore: { type: Number, default: null },
    percentage: { type: Number, default: null },
    isCompleted: { type: Boolean, default: false },
    status: { type: String, enum: ['in-progress', 'completed', 'abandoned'], default: 'in-progress' }
});

// Submission Schema
const submissionSchema = new mongoose.Schema({
    attemptId: { type: mongoose.Schema.Types.ObjectId, ref: 'TestAttempt', required: true, index: true },
    questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    answer: { type: String, required: true },
    language: String,
    submittedAt: { type: Date, default: Date.now },
    isCorrect: Boolean,
    pointsEarned: Number,
    testCaseResults: [{
        input: String,
        expected: String,
        actual: String,
        passed: Boolean,
        error: String,
        executionTime: Number
    }],
    aiEvaluation: {
        score: Number,
        feedback: String,
        evaluatedAt: Date
    }
});

// Session Schema (stored in primary only - small, frequent writes)
const sessionSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    token: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: true },
    ipAddress: String,
    userAgent: String,
    createdAt: { type: Date, default: Date.now }
});

// Invite Token Schema
const inviteTokenSchema = new mongoose.Schema({
    testId: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true, index: true },
    token: { type: String, unique: true, required: true },
    email: { type: String, index: true },
    expiresAt: { type: Date, required: true },
    isUsed: { type: Boolean, default: false },
    usedAt: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: Date.now }
});

// Refresh Token Schema
const refreshTokenSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    token: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now }
});

// Audit Log Schema
const auditLogSchema = new mongoose.Schema({
    action: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    resourceType: String,
    resourceId: String,
    changes: mongoose.Schema.Types.Mixed,
    ipAddress: String,
    createdAt: { type: Date, default: Date.now, index: true }
});

// Model cache
const models = new Map();

/**
 * Get or create model on a specific connection
 */
function getModelOnConnection(connection, name, schema) {
    if (!connection) {
        throw new Error(`No connection provided for model ${name}`);
    }
    const key = `${connection.name}:${name}`;
    if (!models.has(key)) {
        models.set(key, connection.model(name, schema));
    }
    return models.get(key);
}

/**
 * Get User model - Writes: primary, Reads: read3
 */
export const getUserModel = (operation = 'read') => {
    const conn = operation === 'write' 
        ? connections.get('primary') 
        : connections.get('read3') || connections.get('primary');
    return getModelOnConnection(conn, 'User', userSchema);
};

/**
 * Get Test model - Writes: primary, Reads: read1
 */
export const getTestModel = (operation = 'read') => {
    const conn = operation === 'write'
        ? connections.get('primary')
        : connections.get('read1') || connections.get('primary');
    return getModelOnConnection(conn, 'Test', testSchema);
};

/**
 * Get Question model - Writes: primary, Reads: read1
 */
export const getQuestionModel = (operation = 'read') => {
    const conn = operation === 'write'
        ? connections.get('primary')
        : connections.get('read1') || connections.get('primary');
    return getModelOnConnection(conn, 'Question', questionSchema);
};

/**
 * Get TestAttempt model - Writes: primary, Reads: read2
 */
export const getTestAttemptModel = (operation = 'read') => {
    const conn = operation === 'write'
        ? connections.get('primary')
        : connections.get('read2') || connections.get('primary');
    return getModelOnConnection(conn, 'TestAttempt', testAttemptSchema);
};

/**
 * Get Submission model - Writes: primary, Reads: read2
 */
export const getSubmissionModel = (operation = 'read') => {
    const conn = operation === 'write'
        ? connections.get('primary')
        : connections.get('read2') || connections.get('primary');
    return getModelOnConnection(conn, 'Submission', submissionSchema);
};

/**
 * Get Session model - always on primary
 */
export const getSessionModel = () => {
    return getModelOnConnection(connections.get('primary'), 'Session', sessionSchema);
};

/**
 * Get InviteToken model - Writes: primary, Reads: read3
 */
export const getInviteTokenModel = (operation = 'read') => {
    const conn = operation === 'write'
        ? connections.get('primary')
        : connections.get('read3') || connections.get('primary');
    return getModelOnConnection(conn, 'InviteToken', inviteTokenSchema);
};

/**
 * Get RefreshToken model - always on primary
 */
export const getRefreshTokenModel = () => {
    return getModelOnConnection(connections.get('primary'), 'RefreshToken', refreshTokenSchema);
};

/**
 * Get AuditLog model - always on primary
 */
export const getAuditLogModel = () => {
    return getModelOnConnection(connections.get('primary'), 'AuditLog', auditLogSchema);
};

// Backwards compatibility - create model classes that work with both constructor and static methods
function createModelClass(name, schema) {
    let ModelClass = null;
    
    // Define the class constructor
    const Constructor = function(data) {
        if (!ModelClass) {
            const conn = connections.get('primary');
            if (!conn) {
                throw new Error(`Primary MongoDB connection not available for ${name}`);
            }
            ModelClass = conn.model(name, schema);
        }
        return new ModelClass(data);
    };
    
    // Proxy for static methods
    return new Proxy(Constructor, {
        get(target, prop) {
            if (!ModelClass) {
                const conn = connections.get('primary');
                if (!conn) {
                    throw new Error(`Primary MongoDB connection not available for ${name}.${prop}()`);
                }
                ModelClass = conn.model(name, schema);
            }
            return ModelClass[prop];
        },
        construct(target, args) {
            if (!ModelClass) {
                const conn = connections.get('primary');
                if (!conn) {
                    throw new Error(`Primary MongoDB connection not available for ${name}`);
                }
                ModelClass = conn.model(name, schema);
            }
            return new ModelClass(...args);
        }
    });
}

export const User = createModelClass('User', userSchema);
export const Test = createModelClass('Test', testSchema);
export const Question = createModelClass('Question', questionSchema);
export const TestAttempt = createModelClass('TestAttempt', testAttemptSchema);
export const Submission = createModelClass('Submission', submissionSchema);
export const Session = createModelClass('Session', sessionSchema);
export const InviteToken = createModelClass('InviteToken', inviteTokenSchema);
export const RefreshToken = createModelClass('RefreshToken', refreshTokenSchema);
export const AuditLog = createModelClass('AuditLog', auditLogSchema);
