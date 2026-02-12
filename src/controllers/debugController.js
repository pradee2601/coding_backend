/**
 * Debug endpoint to check authentication status
 * Only for development - remove in production
 */

import redisClient from '../config/redis.js';

export const debugController = {
  // Check if tokens exist in browser console
  checkTokensEndpoint: async (req, res) => {
    try {
      res.json({
        message: 'Check browser console - tokens are stored in localStorage under key "tokens"',
        instructions: [
          '1. Open browser DevTools (F12)',
          '2. Go to Application/Storage tab',
          '3. Click LocalStorage',
          '4. Look for "tokens" key',
          '5. Paste this in console: JSON.parse(localStorage.getItem("tokens"))'
        ],
        authHeader: req.headers.authorization || 'NOT SENT',
        hasAuthHeader: !!req.headers.authorization,
        correctFormat: req.headers.authorization?.startsWith('Bearer ') || false
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },

  // Quick Redis connectivity test (Upstash/local)
  redisPing: async (req, res) => {
    try {
      const pong = await redisClient.ping();
      res.json({
        ok: true,
        pong,
        isReady: redisClient.isReady
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error.message,
        isReady: redisClient.isReady
      });
    }
  }
};

export default debugController;
