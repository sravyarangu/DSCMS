import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authenticate = asyncHandler(async (request, response, next) => {
  const cookieName = process.env.COOKIE_NAME || 'dscms_session';
  const token = request.cookies[cookieName];
  if (!token) return response.status(401).json({ success: false, message: 'Authentication required.' });

  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return response.status(401).json({ success: false, message: 'Your session has expired. Please sign in again.' });
  }

  const user = await User.findById(claims.sub);
  if (!user || !user.isActive) {
    return response.status(401).json({ success: false, message: 'Your session is no longer valid.' });
  }
  if ((claims.sessionVersion || 0) !== (user.sessionVersion || 0)) {
    return response.status(401).json({ success: false, message: 'Your session is no longer valid. Please sign in again.' });
  }
  request.user = user;
  next();
});
