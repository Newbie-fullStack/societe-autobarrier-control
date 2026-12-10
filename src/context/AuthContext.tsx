import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { SafeUser } from '../shared/types.ts';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import { idbDelete, idbGetCache, idbSetCache } from '../lib/offlineDb.ts';

interface AuthContextValue {
  user: SafeUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<SafeUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_USER_CACHE_KEY = 'auth_user';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: SafeUser }>('/me');
      setUser(res.user);
      void idbSetCache(AUTH_USER_CACHE_KEY, res.user);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      // Preserve cached session in IndexedDB when offline or facing transient gateway outage
      if (status === 401 || status === 403) {
        setUser(null);
        void idbDelete('cache', AUTH_USER_CACHE_KEY);
      } else {
        const cachedUser = await idbGetCache<SafeUser>(AUTH_USER_CACHE_KEY);
        if (cachedUser) {
          setUser(cachedUser);
        } else {
          setUser(null);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<SafeUser> => {
    const res = await apiFetch<{ user: SafeUser; token: string }>('/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) {
      setAuthToken(res.token);
    }
    setUser(res.user);
    void idbSetCache(AUTH_USER_CACHE_KEY, res.user);
    return res.user;
  };

  const logout = async () => {
    await apiFetch('/logout', { method: 'POST' }).catch(() => null);
    setAuthToken(null);
    setUser(null);
    void idbDelete('cache', AUTH_USER_CACHE_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
