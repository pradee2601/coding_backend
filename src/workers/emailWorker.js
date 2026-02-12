import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import nodemailer from 'nodemailer';

// Only create Redis connection if REDIS_HOST or REDIS_URL is provided
let connection = null;
let emailWorker = null;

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

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

const sendEmail = async ({ to, subject, html }) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.warn('[EMAIL WORKER] EMAIL_USER or EMAIL_PASS not set. Skipping email send.');
        return;
    }

    try {
        const info = await transporter.sendMail({
            from: `"Assessment Platform" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            html
        });
        console.log(`[EMAIL WORKER] Sent email to ${to} | ID: ${info.messageId}`);
    } catch (error) {
        console.error(`[EMAIL WORKER] Nodemailer failed: ${error.message}`);
        throw error;
    }
};

// Worker processing function
const processEmailJob = async (job) => {
    console.log(`[EMAIL WORKER] Processing job ${job.id}: ${job.name}`);
    const { to, subject, html } = job.data;

    try {
        await sendEmail({ to, subject, html });
        return { status: 'sent', to };
    } catch (error) {
        console.error(`[EMAIL WORKER] Failed to send email to ${to}:`, error);
        throw error;
    }
};

// Only create worker if Redis is available
if (connection) {
  emailWorker = new Worker('emailQueue', processEmailJob, { connection });

  emailWorker.on('completed', (job) => {
      console.log(`[EMAIL WORKER] Job ${job.id} completed!`);
  });

  emailWorker.on('failed', (job, err) => {
      console.error(`[EMAIL WORKER] Job ${job.id} failed with ${err.message}`);
  });

  console.log('[EMAIL WORKER] Redis connected - Email worker active');
} else {
  console.log('[EMAIL WORKER] ⚠️ Redis not available - Email worker disabled (synchronous sending only)');
}

export { emailWorker, sendEmail };
