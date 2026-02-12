import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { User, Session } from '../models/index.js';
import redisClient from '../config/redis.js';

class TokenService {
  static generateAccessToken(payload) {
    return jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '15m',
      algorithm: 'HS256'
    });
  }

  static generateRefreshToken(payload) {
    return jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '20d',
      algorithm: 'HS256'
    });
  }

  static verifyAccessToken(token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256']
      });
      return decoded;
    } catch (error) {
      throw new Error('Invalid or expired access token');
    }
  }

  static verifyRefreshToken(token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET, {
        algorithms: ['HS256']
      });
      return decoded;
    } catch (error) {
      throw new Error('Invalid or expired refresh token');
    }
  }

  static async blacklistToken(token, expiresIn) {
    try {
      const key = `blacklist:${token}`;
      await redisClient.setEx(key, Math.ceil(expiresIn / 1000), '1');
    } catch (error) {
      console.warn('Could not blacklist token:', error.message);
    }
  }

  static async isTokenBlacklisted(token) {
    try {
      const key = `blacklist:${token}`;
      const exists = await redisClient.exists(key);
      return exists === 1;
    } catch (error) {
      return false;
    }
  }

  static async storeRefreshToken(userId, token) {
    try {
      const key = `refresh_token:${userId}`;
      await redisClient.setEx(key, 60 * 60 * 24 * 20, token);
    } catch (error) {
      console.warn('Could not store refresh token:', error.message);
    }
  }

  static async getRefreshToken(userId) {
    try {
      const key = `refresh_token:${userId}`;
      return await redisClient.get(key);
    } catch (error) {
      return null;
    }
  }

  static async revokeRefreshToken(userId) {
    try {
      const key = `refresh_token:${userId}`;
      await redisClient.del(key);
    } catch (error) {
      console.warn('Could not revoke refresh token:', error.message);
    }
  }
}

export default TokenService;
