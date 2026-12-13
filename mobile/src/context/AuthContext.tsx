import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { apiRequest, setApiBaseUrl, setAuthToken } from '../api/client';

export interface UserProfile {
  id: string;
  uid: string;
  role: 'user' | 'admin' | 'super_admin';
  permissions?: {
    canChat: boolean;
    canSpeak: boolean;
    canGift: boolean;
    canCreateRoom: boolean;
  };
  name: string;
  email: string;
  phone: string;
  avatarUrl: string;
  countryCode: string;
  gender: string;
  age: number;
  bio: string;
  coinBalance: number;
  diamondBalance: number;
  gemBalance: number;
  charmScore: number;
  vipLevel: number;
  userLevel: number;
  xp: number;
  kycStatus: 'unverified' | 'pending' | 'verified';
  kycUpiId: string;
  inviteCode: string;
  checkinStreak: number;
  lastCheckinDate: string;
  followCount?: number;
  fansCount?: number;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  serverUrl: string;
  updateServerUrl: (url: string) => Promise<void>;
  login: (email: string, password: string, asAdmin?: boolean) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    gender: 'male' | 'female' | 'other';
    age: number;
    inviteCode?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = 'auraparty_jwt';
const SERVER_URL_KEY = 'auraparty_server_url';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverUrl, setServerUrl] = useState('http://10.0.2.2:4000');

  const refreshUser = useCallback(async () => {
    const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
    setUser(res.user);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const savedUrl = await SecureStore.getItemAsync(SERVER_URL_KEY);
        if (savedUrl) {
          setServerUrl(savedUrl);
          setApiBaseUrl(savedUrl);
        }
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (token) {
          setAuthToken(token);
          await refreshUser();
        }
      } catch {
        setAuthToken('');
        await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshUser]);

  const updateServerUrl = async (url: string) => {
    const clean = url.trim().replace(/\/+$/, '');
    setServerUrl(clean);
    setApiBaseUrl(clean);
    await SecureStore.setItemAsync(SERVER_URL_KEY, clean);
  };

  const login = async (email: string, password: string, asAdmin = false) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: { email, password, asAdmin },
    });
    setAuthToken(res.token);
    await SecureStore.setItemAsync(TOKEN_KEY, res.token);
    setUser(res.user);
  };

  const register = async (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    gender: 'male' | 'female' | 'other';
    age: number;
    inviteCode?: string;
  }) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
    setAuthToken(res.token);
    await SecureStore.setItemAsync(TOKEN_KEY, res.token);
    setUser(res.user);
  };

  const logout = async () => {
    setAuthToken('');
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, serverUrl, updateServerUrl, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
