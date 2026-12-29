import { api } from '@/lib/api';
import type { AuthUser } from '@/types/auth';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface SetupAdminPayload {
  fullName: string;
  email: string;
  password: string;
}

export interface UpdateProfilePayload {
  fullName: string;
  phone?: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export const authService = {
  me: async (): Promise<AuthUser> => {
    const res = await api.get<{ user: AuthUser }>('/auth/me');
    return res.data.user;
  },
  login: async (payload: LoginPayload): Promise<AuthUser> => {
    const res = await api.post<{ user: AuthUser }>('/auth/login', payload);
    return res.data.user;
  },
  setupAdmin: async (payload: SetupAdminPayload): Promise<AuthUser> => {
    const res = await api.post<{ user: AuthUser }>('/auth/setup-admin', payload);
    return res.data.user;
  },
  logout: async (): Promise<void> => {
    await api.post('/auth/logout');
  },
  updateProfile: async (payload: UpdateProfilePayload): Promise<AuthUser> => {
    const res = await api.patch<{ user: AuthUser }>('/auth/profile', payload);
    return res.data.user;
  },
  changePassword: async (payload: ChangePasswordPayload): Promise<void> => {
    await api.post('/auth/change-password', payload);
  },
};
