"use client";
export const dynamic = "force-dynamic";

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import {
  ApiHelper,
  clearAuthStorage,
  getTokenExpirationMs,
  isTokenExpired,
  notifySessionExpired,
} from '@/lib/api-helper';

interface User {
  id: string;
  email: string;
  name: string;
  token?: string;
  isEmailVerified?: boolean;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
  loading: boolean;
  verifyEmail: (token: string) => Promise<void>;
  resendVerification: (email: string) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (token: string, newPassword: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  googleLogin: (token: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    setUser(null);
    clearAuthStorage();
  }, []);

  const expireSession = useCallback(() => {
    logout();
    notifySessionExpired();
  }, [logout]);

  // Hydrate and validate saved session on mount
  useEffect(() => {
    if (typeof window === "undefined") {
      setLoading(false);
      return;
    }

    const savedUser = localStorage.getItem('user');
    const token = localStorage.getItem('token');

    if (!savedUser || !token) {
      if (savedUser || token) {
        clearAuthStorage();
      }
      setLoading(false);
      return;
    }

    if (isTokenExpired(token)) {
      expireSession();
      setLoading(false);
      return;
    }

    try {
      const parsedUser = JSON.parse(savedUser);
      setUser({ ...parsedUser, token });
    } catch {
      clearAuthStorage();
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(false);

    // Verify token validity with the backend so revoked/invalidated sessions log out fully
    let cancelled = false;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:1000';
    fetch(`${apiUrl}/auth/profile`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => {
        if (!cancelled && res.status === 401) {
          expireSession();
        }
      })
      .catch(() => {
        // Ignore transient network errors; local JWT expiry checks still enforce expiration
      });

    return () => {
      cancelled = true;
    };
  }, [expireSession]);

  // Proactively log out the moment the active JWT expires or when returning to the tab
  useEffect(() => {
    if (typeof window === "undefined" || !user?.token) return;

    const token = user.token;
    const expMs = getTokenExpirationMs(token);

    if (expMs === null || expMs <= Date.now()) {
      expireSession();
      return;
    }

    const MAX_TIMEOUT_MS = 2_147_483_647;
    const delayMs = Math.min(expMs - Date.now(), MAX_TIMEOUT_MS);
    const timer = window.setTimeout(() => {
      if (isTokenExpired(localStorage.getItem('token'))) {
        expireSession();
      }
    }, delayMs);

    const checkExpiry = () => {
      const currentToken = localStorage.getItem('token');
      if (!currentToken || isTokenExpired(currentToken)) {
        expireSession();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkExpiry();
      }
    };

    window.addEventListener('focus', checkExpiry);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', checkExpiry);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user?.token, expireSession]);

  // Keep logout state synchronized across browser tabs
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleStorageChange = (event: StorageEvent) => {
      if ((event.key === 'token' || event.key === 'user') && !event.newValue) {
        setUser(null);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const login = async (email: string, password: string) => {
    try {
      setLoading(true);
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Login failed');
      }

      const data = await response.json();
      const userData: User = {
        id: data.user._id,
        email: data.user.email,
        name: data.user.displayName,
        token: data.token,
        isEmailVerified: data.user.isEmailVerified,
      };

      setUser(userData);

      if (typeof window !== "undefined") {
        localStorage.setItem('user', JSON.stringify(userData));
        localStorage.setItem('token', data.token);
      }
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const register = async (email: string, password: string, name: string) => {
    try {
      setLoading(true);
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, displayName: name }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Registration failed');
      }

      const data = await response.json();
      const userData: User = {
        id: data.user._id,
        email: data.user.email,
        name: data.user.displayName,
        token: data.token,
        isEmailVerified: data.user.isEmailVerified,
      };
      
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

const googleLogin = async (idToken: string) => {
  try {
    setLoading(true);
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/auth/google/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: idToken }),
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Google login failed');
    }

    const data = await response.json();
    const userData: User = {
      id: data.user._id,
      email: data.user.email,
      name: data.user.displayName || data.user.firstName + ' ' + data.user.lastName,
      token: data.token,
      isEmailVerified: data.user.isEmailVerified || true,
    };

    setUser(userData);

    if (typeof window !== "undefined") {
      localStorage.setItem('user', JSON.stringify(userData));
      localStorage.setItem('token', data.token);
    }
    
    return data;
  } catch (error) {
    console.error('Google login error:', error);
    throw error;
  } finally {
    setLoading(false);
  }
};

  const verifyEmail = async (token: string) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Email verification failed');
      }

      return await response.json();
    } catch (error) {
      console.error('Email verification error:', error);
      throw error;
    }
  };

  const resendVerification = async (email: string) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/resend-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to resend verification email');
      }

      return await response.json();
    } catch (error) {
      console.error('Resend verification error:', error);
      throw error;
    }
  };

  const forgotPassword = async (email: string) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to send reset email');
      }

      return await response.json();
    } catch (error) {
      console.error('Forgot password error:', error);
      throw error;
    }
  };

const resetPassword = async (token: string, newPassword: string) => {
  try {
    setLoading(true);
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Password reset failed');
    }

    const data = await response.json();
    
    // Clear any existing user data since password was reset
    setUser(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem('user');
      localStorage.removeItem('token');
    }
    
    return data;
  } catch (error) {
    console.error('Reset password error:', error);
    throw error;
  } finally {
    setLoading(false);
  }
};

  const changePassword = async (currentPassword: string, newPassword: string) => {
    try {
      const response = await ApiHelper.fetch('/auth/change-password', {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Password change failed');
      }

      return await response.json();
    } catch (error) {
      console.error('Change password error:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      login, 
      register, 
      logout, 
      loading,
      verifyEmail,
      resendVerification,
      forgotPassword,
      resetPassword,
      googleLogin,
      changePassword
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};