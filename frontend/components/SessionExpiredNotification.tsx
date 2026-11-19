"use client";

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { useSessionExpiry } from '@/hooks/useSessionExpiry';
import { AuthModal } from '@/components/auth/AuthModal';

export const SessionExpiredNotification = () => {
  const { showMessage, dismissMessage } = useSessionExpiry();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const handleOpenSignIn = () => {
    dismissMessage();
    setIsAuthModalOpen(true);
  };

  return (
    <>
      <AnimatePresence>
        {showMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className="fixed top-4 left-4 right-4 sm:left-auto sm:right-4 z-[60] max-w-md mx-auto sm:mx-0"
          >
            <div className="flex items-start gap-3 px-4 py-3 border border-amber-200 bg-amber-50 text-amber-900 rounded-xl shadow-lg">
              <AlertTriangle size={20} className="flex-shrink-0 mt-0.5 text-amber-600" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm">Your session expired</p>
                <p className="text-xs sm:text-sm text-amber-800 mt-0.5">
                  You have been logged out. Please sign in again to continue.
                </p>
                <button
                  type="button"
                  onClick={handleOpenSignIn}
                  className="mt-2 inline-flex items-center px-3 py-1.5 text-xs font-medium bg-amber-900 text-white rounded-lg hover:bg-amber-800 transition-colors"
                >
                  Sign In
                </button>
              </div>
              <button
                type="button"
                onClick={dismissMessage}
                aria-label="Dismiss notification"
                className="flex-shrink-0 p-1 text-amber-600 hover:text-amber-800 transition-colors rounded"
              >
                <X size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        defaultTab="login"
      />
    </>
  );
};
