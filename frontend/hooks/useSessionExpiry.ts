"use client";

import { useEffect, useState, useCallback, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { setSessionExpiredCallback } from '@/lib/api-helper';

export const useSessionExpiry = () => {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [sessionExpired, setSessionExpired] = useState(false);
  const [showMessage, setShowMessage] = useState(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSessionExpiry = useCallback(() => {
    console.log('Session expired, logging out user fully...');
    logout();
    setSessionExpired(true);
    setShowMessage(true);

    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }

    dismissTimerRef.current = setTimeout(() => {
      setShowMessage(false);
    }, 6000);

    // Leave protected pages immediately once logged out
    if (pathname?.startsWith('/checkout')) {
      router.replace('/cart');
    } else if (pathname?.startsWith('/orders')) {
      router.replace('/');
    }
  }, [logout, pathname, router]);

  useEffect(() => {
    setSessionExpiredCallback(handleSessionExpiry);

    return () => {
      setSessionExpiredCallback(null);
    };
  }, [handleSessionExpiry]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  // Clear expired-session state once the user logs back in
  useEffect(() => {
    if (user) {
      setSessionExpired(false);
      setShowMessage(false);
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    }
  }, [user]);

  const dismissMessage = useCallback(() => {
    setShowMessage(false);
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }
  }, []);

  return {
    sessionExpired,
    showMessage,
    dismissMessage,
  };
};
