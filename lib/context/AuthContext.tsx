'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, ApiError } from '@/lib/apiClient';
import { User, CurrencyCode } from '@/types';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (
    name: string,
    email: string,
    password: string,
    confirmPassword: string
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
  toggleSaveDestination: (cityId: string) => Promise<void>;
  loginAsDemo: () => Promise<boolean>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ success: boolean; user: any }>('/api/auth/me');
      if (data && data.user) {
        setUser({
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
          avatar: data.user.profileImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
          currency: data.user.currency || 'INR',
          language: data.user.language || 'en',
          role: data.user.role || 'user',
          savedItineraries: data.user.savedItineraries || [],
        });
        return;
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    try {
      const data = await apiFetch<{ success: boolean; user: any }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      if (data && data.user) {
        const u = {
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
          avatar: data.user.profileImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
          currency: data.user.currency || 'INR',
          language: data.user.language || 'en',
          role: data.user.role || 'user',
          savedItineraries: data.user.savedItineraries || [],
        };
        setUser(u);
        return { success: true };
      }
      return { success: false, error: 'Invalid credentials' };
    } catch (err: any) {
      return { success: false, error: err instanceof ApiError ? err.message : 'Unable to sign in' };
    }
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    confirmPassword: string
  ) => {
    try {
      const data = await apiFetch<{ success: boolean; user: any }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, confirmPassword }),
      });

      if (data && data.user) {
        const u = {
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
          avatar: data.user.profileImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
          currency: data.user.currency || 'INR',
          language: data.user.language || 'en',
          role: data.user.role || 'user',
          savedItineraries: data.user.savedItineraries || [],
        };
        setUser(u);
        return { success: true };
      }
      return { success: false, error: 'Registration failed' };
    } catch (err: any) {
      return { success: false, error: err instanceof ApiError ? err.message : 'Unable to register' };
    }
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    router.push('/login');
  };

  const updateUser = async (updates: Partial<User>) => {
    if (!user) return;
    try {
      const apiUpdates = updates.avatar !== undefined
        ? { ...updates, profileImage: updates.avatar }
        : updates;
      const data = await apiFetch<{ success: boolean; user: any }>('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify(apiUpdates),
      });
      if (data && data.user) {
        setUser((prev) => (prev ? { ...prev, ...updates, avatar: data.user.profileImage || '' } : null));
      }
    } catch (error) {
      console.error('Failed to update user profile:', error);
    }
  };

  const toggleSaveDestination = async (cityId: string) => {
    if (typeof window !== 'undefined') {
      try {
        const key = `gt_saved_cities_${user?.id || 'guest'}`;
        const raw = localStorage.getItem(key);
        let list: string[] = raw ? JSON.parse(raw) : [];
        if (list.includes(cityId)) {
          list = list.filter((id) => id !== cityId);
        } else {
          list.push(cityId);
        }
        localStorage.setItem(key, JSON.stringify(list));
        await apiFetch('/api/user/profile', {
          method: 'PATCH',
          body: JSON.stringify({ savedDestinations: list.map((id) => ({ cityId: id, addedAt: new Date().toISOString() })) }),
        });
      } catch {}
    }
  };

  const loginAsDemo = async () => {
    const res = await login('alex.morgan@globetrotter.io', 'demo123456');
    return res.success;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
        updateUser,
        toggleSaveDestination,
        loginAsDemo,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
