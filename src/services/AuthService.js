import bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../models/index.js';
import TokenService from './TokenService.js';

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClient = googleClientId ? new OAuth2Client(googleClientId) : null;

class AuthService {
  static async signup(payload) {
    const { email, password, firstName, lastName, role = 'candidate' } = payload;

    if (!email || !password || !firstName || !lastName) {
      throw new Error('Missing required fields');
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new Error('User with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = new User({
      email,
      passwordHash: hashedPassword,
      firstName,
      lastName,
      role: role
    });

    await user.save();

    const accessToken = TokenService.generateAccessToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role
    });

    const refreshToken = TokenService.generateRefreshToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role
    });

    await TokenService.storeRefreshToken(user._id.toString(), refreshToken);

    console.log(`User signed up: ${email}`);

    return {
      userId: user._id.toString(),
      accessToken,
      refreshToken
    };
  }

  static async login(payload) {
    const { email, password } = payload;

    const user = await User.findOne({ email, deletedAt: null });

    if (!user) {
      throw new Error('Invalid email or password');
    }

    if (!user.passwordHash) {
      throw new Error('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new Error('Invalid email or password');
    }

    const accessToken = TokenService.generateAccessToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role
    });

    const refreshToken = TokenService.generateRefreshToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role
    });

    await TokenService.storeRefreshToken(user._id.toString(), refreshToken);

    console.log(`User logged in: ${email}`);

    return {
      userId: user._id.toString(),
      accessToken,
      refreshToken,
      user: {
        id: user._id.toString(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role
      }
    };
  }

  static async refreshToken(token) {
    const payload = TokenService.verifyRefreshToken(token);

    const storedToken = await TokenService.getRefreshToken(payload.userId);

    if (!storedToken || storedToken !== token) {
      throw new Error('Invalid refresh token');
    }

    const newAccessToken = TokenService.generateAccessToken(payload);
    const newRefreshToken = TokenService.generateRefreshToken(payload);

    await TokenService.storeRefreshToken(payload.userId, newRefreshToken);

    console.log(`Token refreshed for user: ${payload.userId}`);

    return { accessToken: newAccessToken, refreshToken: newRefreshToken };
  }

  static async logout(userId) {
    await TokenService.revokeRefreshToken(userId);
    console.log(`User logged out: ${userId}`);
  }

  static async loginWithGoogle(idToken, defaultRole = 'candidate') {
    if (!googleClient) {
      throw new Error('Google OAuth is not configured on the server');
    }

    if (!idToken) {
      throw new Error('Missing Google ID token');
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: googleClientId
    });

    const payload = ticket.getPayload();

    if (!payload || !payload.email) {
      throw new Error('Unable to verify Google account');
    }

    const email = payload.email;
    const firstName = payload.given_name || 'Google';
    const lastName = payload.family_name || 'User';

    let user = await User.findOne({ email, deletedAt: null });

    if (!user) {
      user = new User({
        email,
        firstName,
        lastName,
        role: defaultRole,
        // Mark as social login user with no password hash
        passwordHash: null
      });

      await user.save();
      console.log(`User created via Google login: ${email}`);
    } else {
      console.log(`User logged in via Google: ${email}`);
    }

    const accessToken = TokenService.generateAccessToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role
    });

    const refreshToken = TokenService.generateRefreshToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role
    });

    await TokenService.storeRefreshToken(user._id.toString(), refreshToken);

    return {
      userId: user._id.toString(),
      accessToken,
      refreshToken,
      user: {
        id: user._id.toString(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role
      }
    };
  }
}

export default AuthService;
