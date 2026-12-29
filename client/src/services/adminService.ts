import { api } from '@/lib/api';
import type { BusinessSettingsDTO } from '@/types/auth';

export interface UserDTO {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  roleId: number;
  roleName: string;
  isActive: boolean;
  canOverrideNegativeStock: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface RoleDTO {
  id: number;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionIds: number[];
}

export interface PermissionDTO {
  id: number;
  code: string;
  name: string;
  module: string;
  description: string | null;
}

export interface NotificationDTO {
  id: number;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  entityType: string | null;
  entityId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLogDTO {
  id: number;
  userId: number | null;
  userName: string | null;
  userEmail: string | null;
  action: string;
  module: string;
  entityType: string | null;
  entityId: number | null;
  entityLabel: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export const adminService = {
  listUsers: (params?: Record<string, string | number | undefined>) =>
    api.get<UserDTO[]>('/users', params),
  createUser: async (payload: Record<string, unknown>) => {
    const res = await api.post<UserDTO>('/users', payload);
    return res.data;
  },
  updateUser: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.patch<UserDTO>(`/users/${id}`, payload);
    return res.data;
  },
  listRoles: async () => {
    const res = await api.get<{ roles: RoleDTO[]; permissions: PermissionDTO[] }>('/users/roles');
    return res.data;
  },
  updateRolePermissions: async (roleId: number, permissionIds: number[]) => {
    const res = await api.put<{ roles: RoleDTO[]; permissions: PermissionDTO[] }>(
      `/users/roles/${roleId}/permissions`,
      { permissionIds }
    );
    return res.data;
  },
  listNotifications: async (params?: { unreadOnly?: boolean; type?: string }) => {
    const res = await api.get<{ items: NotificationDTO[]; unreadCount: number }>(
      '/notifications',
      params
    );
    return res.data;
  },
  markNotificationRead: async (id: number) => {
    await api.patch(`/notifications/${id}/read`);
  },
  markAllNotificationsRead: async () => {
    await api.post('/notifications/read-all');
  },
  listActivityLogs: (params?: Record<string, string | number | undefined>) =>
    api.get<ActivityLogDTO[]>('/activity-logs', params),
  getSettings: async () => {
    const res = await api.get<BusinessSettingsDTO>('/settings');
    return res.data;
  },
  updateSettings: async (payload: Record<string, unknown>) => {
    const res = await api.put<BusinessSettingsDTO>('/settings', payload);
    return res.data;
  },
};
