import type { Request, Response, NextFunction } from 'express';
import { AUTH_COOKIE_NAME } from '../../config/constants';
import { env } from '../../config/env';
import * as authService from './auth.service';
import { logActivity } from '../../utils/activityLogger';

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authService.loginUser(req.body, req.ip);
    res.cookie(AUTH_COOKIE_NAME, result.token, getCookieOptions());
    res.json({
      success: true,
      data: {
        user: result.user,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function setupAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authService.setupInitialAdmin(req.body, req.ip);
    res.cookie(AUTH_COOKIE_NAME, result.token, getCookieOptions());
    res.status(201).json({
      success: true,
      data: {
        user: result.user,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (req.user) {
      await logActivity({
        userId: req.user.id,
        action: 'USER_LOGOUT',
        module: 'auth',
        entityType: 'user',
        entityId: req.user.id,
        entityLabel: req.user.email,
        ipAddress: req.ip,
      });
    }
    res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
}

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await authService.getCurrentUser(req.user!.id);
    res.json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function updateProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await authService.updateUserProfile(req.user!.id, req.body, req.ip);
    res.json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token } = await authService.changeUserPassword(req.user!.id, req.body, req.ip);
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    next(error);
  }
}
