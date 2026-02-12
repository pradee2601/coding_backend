import crypto from 'crypto';
import { InviteToken, Test, User } from '../models/index.js';
import { emailQueue } from '../config/queues.js';

class InviteService {
    static async createInvites(testId, emails, createdBy) {
        const test = await Test.findById(testId);
        if (!test) {
            throw new Error('Test not found');
        }

        if (test.createdBy.toString() !== createdBy) {
            throw new Error('Unauthorized to invite users for this test');
        }

        const invites = [];
        const errors = [];

        for (const email of emails) {
            try {
                // Check if user already exists
                const existingUser = await User.findOne({ email });
                // Generate token
                const token = crypto.randomBytes(32).toString('hex');
                const expiresAt = new Date();
                expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiry

                const invite = new InviteToken({
                    testId,
                    email,
                    token,
                    expiresAt,
                    createdBy
                });

                await invite.save();

                // Add to Email Queue
                const inviteLink = `${process.env.FRONTEND_URL}/verify-token?token=${token}`;

                // Professional Email Template
                const emailHtml = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: 'Inter', system-ui, -apple-system, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; }
                        .container { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); overflow: hidden; border: 1px solid #e2e8f0; }
                        .header { background: #0f172a; padding: 32px 40px; text-align: center; }
                        .header h1 { color: #f8fafc; margin: 0; font-size: 24px; font-weight: 600; letter-spacing: -0.5px; }
                        .content { padding: 40px; color: #334155; line-height: 1.6; }
                        .test-card { background: #f1f5f9; padding: 24px; border-radius: 8px; margin: 24px 0; border-left: 4px solid #3b82f6; }
                        .test-title { font-weight: 700; color: #0f172a; font-size: 18px; display: block; margin-bottom: 8px; }
                        .test-meta { font-size: 14px; color: #64748b; }
                        .cta-button { display: inline-block; background-color: #3b82f6; color: #ffffff; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; text-align: center; margin-top: 20px; box-shadow: 0 4px 6px -1px rgba(59, 130, 246, 0.5); }
                        .cta-button:hover { background-color: #2563eb; }
                        .footer { padding: 24px; text-align: center; color: #94a3b8; font-size: 12px; background: #f8fafc; border-top: 1px solid #e2e8f0; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>Coding Assessment Invitation</h1>
                        </div>
                        <div class="content">
                            <p>Hello,</p>
                            <p>You have been invited to participate in a technical skill assessment.</p>
                            
                            <div class="test-card">
                                <span class="test-title">${test.title}</span>
                                <span class="test-meta">Please set aside uninterrupted time to complete this assessment.</span>
                            </div>

                            <div style="text-align: center;">
                                <a href="${inviteLink}" class="cta-button">Start Assessment</a>
                            </div>
                            
                            <p style="margin-top: 32px; font-size: 14px;">Link not working? Copy and paste this URL into your browser:<br>
                            <a href="${inviteLink}" style="color: #3b82f6; word-break: break-all;">${inviteLink}</a></p>
                        </div>
                        <div class="footer">
                            <p>© ${new Date().getFullYear()} Formatting Intelligence. All rights reserved.</p>
                            <p>If you did not expect this invitation, please ignore this email.</p>
                        </div>
                    </div>
                </body>
                </html>
                `;

                await emailQueue.add('send-invite', {
                    to: email,
                    subject: `Take your assessment: ${test.title}`,
                    html: emailHtml
                });

                invites.push({ email, token, inviteLink });
            } catch (error) {
                console.error(`Failed to create invite for ${email}`, error);
                errors.push({ email, error: error.message });
            }
        }

        return { invites, errors };
    }

    static async validateInvite(token) {
        const invite = await InviteToken.findOne({ token, isUsed: false }); // Ensure not used

        if (!invite) {
            throw new Error('Invalid or used invite token');
        }

        if (new Date() > invite.expiresAt) {
            throw new Error('Invite token has expired');
        }

        // Get test details
        const test = await Test.findById(invite.testId).select('title duration totalQuestions');
        if (!test) {
            throw new Error('Associated test not found');
        }

        // Check if user exists
        const existingUser = await User.findOne({ email: invite.email });

        return {
            valid: true,
            email: invite.email,
            test,
            userExists: !!existingUser
        };
    }

    static async markInviteAsUsed(token, userId) {
        const invite = await InviteToken.findOne({ token });
        if (!invite) return;

        invite.isUsed = true;
        invite.usedAt = new Date();
        // invite.usedBy = userId; // Schema doesn't have usedBy, but good to have
        await invite.save();
    }
}

export default InviteService;
