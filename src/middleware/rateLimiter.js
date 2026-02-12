import cache from '../config/cache.js';

const requests = new Map();

const rateLimiter = (options = {}) => {
  const {
    windowMs = 15 * 60 * 1000,  // 15 minutes default
    maxRequests = 100,
    keyGenerator = (req) => req.ip || 'unknown'
  } = options;

  return async (req, res, next) => {
    try {
      const key = keyGenerator(req);
      const now = Date.now();
      const windowStart = now - windowMs;
      
      // Get or initialize request timestamps for this key
      if (!requests.has(key)) {
        requests.set(key, []);
      }
      
      const timestamps = requests.get(key).filter(t => t > windowStart);
      timestamps.push(now);
      requests.set(key, timestamps);

      // Set headers
      const remaining = Math.max(0, maxRequests - timestamps.length);
      res.setHeader('X-RateLimit-Limit', maxRequests);
      res.setHeader('X-RateLimit-Remaining', remaining);
      res.setHeader('X-RateLimit-Reset', new Date(now + windowMs).toISOString());

      if (timestamps.length > maxRequests) {
        return res.status(429).json({ 
          error: 'Too many requests, please try again later',
          retryAfter: Math.ceil(windowMs / 1000)
        });
      }

      next();
    } catch (error) {
      console.warn('Rate limiter error:', error.message);
      next(); // Fail open
    }
  };
};

// Cleanup old entries every 10 minutes
setInterval(() => {
  const now = Date.now();
  const fifteenMinutes = 15 * 60 * 1000;
  for (const [key, timestamps] of requests.entries()) {
    const valid = timestamps.filter(t => now - t < fifteenMinutes);
    if (valid.length === 0) {
      requests.delete(key);
    } else {
      requests.set(key, valid);
    }
  }
}, 600000);

export default rateLimiter;
