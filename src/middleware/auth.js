import TokenService from '../services/TokenService.js';

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      console.warn('❌ No authorization header provided');
      return res.status(401).json({ 
        error: 'Missing authorization header',
        hint: 'Include "Authorization: Bearer <token>" header'
      });
    }

    if (!authHeader.startsWith('Bearer ')) {
      console.warn('❌ Invalid authorization header format:', authHeader.substring(0, 20));
      return res.status(401).json({ 
        error: 'Invalid authorization header format',
        hint: 'Header must start with "Bearer "'
      });
    }

    const token = authHeader.slice(7);
    
    if (!token) {
      console.warn('❌ Empty token after Bearer');
      return res.status(401).json({ 
        error: 'Missing or invalid authorization header',
        hint: 'Token is empty after Bearer'
      });
    }

    const isBlacklisted = await TokenService.isTokenBlacklisted(token);
    if (isBlacklisted) {
      return res.status(401).json({ error: 'Token has been revoked' });
    }

    const payload = TokenService.verifyAccessToken(token);

    req.userId = payload.userId;
    req.userEmail = payload.email;
    req.userRole = payload.role;

    next();
  } catch (error) {
    console.error('❌ Auth middleware error:', error.message);
    res.status(401).json({ 
      error: error.message || 'Invalid token',
      hint: 'Token may be expired or invalid'
    });
  }
};

const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.userRole || !allowedRoles.includes(req.userRole)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
};

export { authMiddleware, requireRole };
