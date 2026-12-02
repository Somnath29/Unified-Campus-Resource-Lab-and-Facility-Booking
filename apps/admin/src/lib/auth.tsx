import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from './api';

interface User {
  id: string;
  email: string;
  name?: string;
  role: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load user on mount - but handle 401 gracefully (user not logged in)
    authAPI.me()
      .then((res) => setUser(res.data.user || res.data))
      .catch((error) => {
        // 401 means not logged in, which is fine
        if (error.response?.status === 401) {
          setUser(null);
        } else {
          console.error('Failed to load user:', error);
          setUser(null);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const res = await authAPI.login(email, password);
    // Some backends return only a success message; fall back to /auth/me.
    const loggedIn = res.data?.user ?? (await authAPI.me()).data.user;
    setUser(loggedIn);
  };

  const logout = async () => {
    await authAPI.logout();
    setUser(null);
  };

  const logoutAll = async () => {
    await authAPI.logoutAll();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, logoutAll }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
