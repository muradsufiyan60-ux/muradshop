import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

export interface AccessTokenPayload {
  sub: number;
  roleId: number;
  tokenVersion: number;
}

let runtimeJwtSecret = env.JWT_SECRET?.trim() || '';

export function hasJwtSecret(): boolean {
  return runtimeJwtSecret.length >= 16;
}

export function setRuntimeJwtSecret(secret: string): void {
  if (secret && secret.trim().length >= 16) {
    runtimeJwtSecret = secret.trim();
  }
}

function getSigningSecret(): string {
  if (runtimeJwtSecret.length >= 16) {
    return runtimeJwtSecret;
  }
  if (env.JWT_SECRET && env.JWT_SECRET.trim().length >= 16) {
    runtimeJwtSecret = env.JWT_SECRET.trim();
    return runtimeJwtSecret;
  }
  throw new Error('JWT signing secret is not initialized');
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, getSigningSecret(), options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, getSigningSecret());
  if (typeof decoded === 'string' || !decoded || typeof decoded.sub !== 'number') {
    throw new Error('Invalid token payload');
  }
  return {
    sub: decoded.sub,
    roleId: Number(decoded.roleId),
    tokenVersion: Number(decoded.tokenVersion),
  };
}
