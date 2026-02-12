import InviteService from '../services/InviteService.js';

const inviteController = {
    sendInvites: async (req, res, next) => {
        try {
            // Expecting { testId, emails: [] }
            const { testId, emails } = req.body;

            if (!testId || !emails || !Array.isArray(emails) || emails.length === 0) {
                return res.status(400).json({ error: 'Missing testId or emails list' });
            }

            const result = await InviteService.createInvites(testId, emails, req.userId);
            res.status(201).json(result);
        } catch (error) {
            next(error);
        }
    },

    validateInvite: async (req, res, next) => {
        try {
            const { token } = req.body;

            if (!token) {
                return res.status(400).json({ error: 'Token is required' });
            }

            const result = await InviteService.validateInvite(token);
            res.json(result);
        } catch (error) {
            // Return 400 for validation errors instead of 500
            res.status(400).json({ error: error.message });
        }
    }
};

export default inviteController;
