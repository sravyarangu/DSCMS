import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import User from '../models/User.js';
import { isEmailConfigured, sendPasswordResetEmail } from '../services/emailService.js';
import { getPublicUser, hashResetToken, verifyCredentials } from '../services/authService.js';
import { generateToken, getCookieOptions } from '../utils/generateToken.js';
import { writeAuditLog } from '../middleware/auditMiddleware.js';
import { runMongoTransaction } from '../utils/runMongoTransaction.js';

export async function login(request, response) {
  const user = await verifyCredentials(request.body.userId, request.body.password);
  if (!user) return response.status(401).json({ success: false, message: 'Invalid User ID, username, or password.' });

  await writeAuditLog({ user, action: 'login', module: 'auth', recordId: user.id, status: 'Success' });
  const token = generateToken(user.id, user.sessionVersion || 0);
  response.cookie(process.env.COOKIE_NAME || 'dscms_session', token, {
    ...getCookieOptions(),
    maxAge: 8 * 60 * 60 * 1000,
  });
  return response.json({ success: true, data: { user: await getPublicUser(user) } });
}

export async function logout(request, response) {
  await writeAuditLog({ user: request.user, action: 'logout', module: 'auth', recordId: request.user.id, status: 'Success' });
  response.clearCookie(process.env.COOKIE_NAME || 'dscms_session', getCookieOptions());
  return response.json({ success: true, message: 'Signed out successfully.' });
}

export async function me(request, response) {
  return response.json({ success: true, data: { user: await getPublicUser(request.user) } });
}

export async function changePassword(request, response) {
  const user = await User.findById(request.user._id).select('+passwordHash');
  if (!user || !user.isActive) {
    return response.status(401).json({ success: false, message: 'Your session is no longer valid.' });
  }
  if (!await bcrypt.compare(request.body.currentPassword, user.passwordHash)) {
    return response.status(400).json({ success: false, message: 'Current password is incorrect.' });
  }
  if (await bcrypt.compare(request.body.newPassword, user.passwordHash)) {
    return response.status(400).json({ success: false, message: 'Choose a new password different from your current password.' });
  }

  const passwordHash = await bcrypt.hash(request.body.newPassword, 12);
  const currentSessionVersion = user.sessionVersion || 0;
  const updatedUser = await runMongoTransaction(async (session) => {
    const changedUser = await User.findOneAndUpdate({
      _id: user._id,
      passwordHash: user.passwordHash,
      $or: currentSessionVersion === 0
        ? [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }]
        : [{ sessionVersion: currentSessionVersion }],
    }, {
      $set: { passwordHash },
      $inc: { sessionVersion: 1 },
    }, { new: true, runValidators: true, session }).select('+passwordHash');
    if (!changedUser) {
      throw Object.assign(new Error('Your password changed in another session. Sign in again before retrying.'), { status: 409 });
    }
    await writeAuditLog({
      user: changedUser,
      action: 'password-changed',
      module: 'auth',
      recordId: changedUser.id,
      status: 'Success',
      session,
    });
    return changedUser;
  });

  const token = generateToken(updatedUser.id, updatedUser.sessionVersion);
  response.cookie(process.env.COOKIE_NAME || 'dscms_session', token, {
    ...getCookieOptions(),
    maxAge: 8 * 60 * 60 * 1000,
  });
  return response.json({ success: true, message: 'Password changed successfully.' });
}

export async function forgotPassword(request, response) {
  if (!isEmailConfigured() || !process.env.FRONTEND_URL) {
    const error = new Error('Password reset email is not configured. Contact the system administrator.');
    error.status = 503;
    throw error;
  }
  const email = request.body.email;
  const user = await User.findOne({ email, isActive: true }).select('+passwordResetTokenHash +passwordResetExpiresAt');
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.passwordResetTokenHash = hashResetToken(token);
    user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    try {
      await sendPasswordResetEmail(user.email, token);
    } catch (error) {
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpiresAt = undefined;
      await user.save();
      throw error;
    }
  }
  return response.json({
    success: true,
    message: 'If an active account matches that email, a password reset link will be sent.',
  });
}

export async function resetPassword(request, response) {
  const tokenHash = hashResetToken(request.body.token);
  const candidate = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
    isActive: true,
  }).select('_id');
  if (!candidate) return response.status(400).json({ success: false, message: 'This reset link is invalid or expired.' });

  const passwordHash = await bcrypt.hash(request.body.password, 12);
  const user = await runMongoTransaction(async (session) => {
    const changedUser = await User.findOneAndUpdate({
      _id: candidate._id,
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isActive: true,
    }, {
      $set: { passwordHash },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
      $inc: { sessionVersion: 1 },
    }, { new: true, runValidators: true, session });
    if (!changedUser) return null;
    await writeAuditLog({
      user: changedUser,
      action: 'password-reset',
      module: 'auth',
      recordId: changedUser.id,
      status: 'Success',
      session,
    });
    return changedUser;
  });
  if (!user) return response.status(400).json({ success: false, message: 'This reset link is invalid or expired.' });
  return response.json({ success: true, message: 'Password updated. You can now sign in.' });
}
