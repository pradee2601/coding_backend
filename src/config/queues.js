import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null // Required by BullMQ
});

// Configure Queues
export const emailQueue = new Queue('emailQueue', { connection });
export const codeExecutionQueue = new Queue('codeExecutionQueue', { connection });

// Optional: Log queue events
emailQueue.on('error', (err) => console.error('Email Queue Error:', err));
codeExecutionQueue.on('error', (err) => console.error('Code Queue Error:', err));

console.log('Queues initialized: emailQueue, codeExecutionQueue');
