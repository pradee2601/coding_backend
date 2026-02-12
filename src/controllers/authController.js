import AuthService from '../services/AuthService.js';
import InviteService from '../services/InviteService.js';
import AttemptService from '../services/AttemptService.js';

const authController = {
  signup: async (req, res, next) => {
    try {
      const { email, password, firstName, lastName, role, inviteToken } = req.body;

      if (!email || !password || !firstName || !lastName) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      // If invite token is present, validate it
      let linkedTestId = null;
      if (inviteToken) {
        try {
          const validation = await InviteService.validateInvite(inviteToken);
          if (validation.email && validation.email !== email) {
            return res.status(400).json({ error: 'Email does not match invite token' });
          }
          linkedTestId = validation.test._id;
        } catch (error) {
          return res.status(400).json({ error: error.message });
        }
      }

      const { userId, accessToken, refreshToken } = await AuthService.signup({
        email,
        password,
        firstName,
        lastName,
        role: role || 'candidate'
      });

      // Mark invite as used and create attempt
      let attempt = null;
      if (inviteToken && linkedTestId) {
        await InviteService.markInviteAsUsed(inviteToken, userId);
        attempt = await AttemptService.startAttempt(userId, linkedTestId);
      }

      res.status(201).json({
        userId,
        accessToken,
        refreshToken,
        user: { email, firstName, lastName, role: role || 'candidate' },
        // When signup comes from an invite, return the created/resumed attempt
        attemptId: attempt ? attempt._id : null
      });
    } catch (error) {
      next(error);
    }
  },

  login: async (req, res, next) => {
    try {
      const { email, password, inviteToken } = req.body;

      if (!email || !password) {
        return res.status(400).json({ error: 'Missing email or password' });
      }

      // If an invite token is provided, validate it first so we can immediately start the test
      let linkedTestId = null;
      if (inviteToken) {
        try {
          const validation = await InviteService.validateInvite(inviteToken);
          if (validation.email && validation.email !== email) {
            return res.status(400).json({ error: 'Email does not match invite token' });
          }
          linkedTestId = validation.test._id;
        } catch (error) {
          return res.status(400).json({ error: error.message });
        }
      }

      const { userId, accessToken, refreshToken, user } = await AuthService.login({
        email,
        password
      });

      // If this login came from an invite, mark it as used and start/resume the attempt
      let attempt = null;
      if (inviteToken && linkedTestId) {
        await InviteService.markInviteAsUsed(inviteToken, userId);
        // Allow retake if they've already completed this test, since recruiter sent a new invite
        attempt = await AttemptService.startAttempt(userId, linkedTestId, true);
      }

      res.json({
        userId,
        accessToken,
        refreshToken,
        user,
        // When login comes via invite, return attemptId so frontend can go directly to coding test
        attemptId: attempt ? attempt._id : null
      });
    } catch (error) {
      next(error);
    }
  },

  googleLogin: async (req, res, next) => {
    try {
      const { idToken, inviteToken, role } = req.body;

      if (!idToken) {
        return res.status(400).json({ error: 'Missing Google ID token' });
      }

      // If an invite token is provided, validate it so we can immediately start the test
      let linkedTestId = null;
      if (inviteToken) {
        try {
          const validation = await InviteService.validateInvite(inviteToken);
          linkedTestId = validation.test._id;
        } catch (error) {
          return res.status(400).json({ error: error.message });
        }
      }

      const { userId, accessToken, refreshToken, user } = await AuthService.loginWithGoogle(idToken, role || 'candidate');

      // If this login came from an invite, mark it as used and start/resume the attempt
      let attempt = null;
      if (inviteToken && linkedTestId) {
        await InviteService.markInviteAsUsed(inviteToken, userId);
        attempt = await AttemptService.startAttempt(userId, linkedTestId, true);
      }

      res.json({
        userId,
        accessToken,
        refreshToken,
        user,
        attemptId: attempt ? attempt._id : null
      });
    } catch (error) {
      next(error);
    }
  },

  refreshToken: async (req, res, next) => {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        return res.status(400).json({ error: 'Refresh token required' });
      }

      const { accessToken, refreshToken: newRefreshToken } = await AuthService.refreshToken(refreshToken);

      res.json({
        accessToken,
        refreshToken: newRefreshToken
      });
    } catch (error) {
      next(error);
    }
  },

  logout: async (req, res, next) => {
    try {
      if (!req.userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      await AuthService.logout(req.userId);

      res.json({ success: true, message: 'Logged out successfully' });
    } catch (error) {
      next(error);
    }
  },

  verify: async (req, res, next) => {
    try {
      if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      // Optionally fetch user details from database
      res.json({
        authenticated: true,
        userId: req.userId,
        user: {
          id: req.userId,
          email: req.email || 'user@example.com'
        }
      });
    } catch (error) {
      next(error);
    }
  }
};

export default authController;
