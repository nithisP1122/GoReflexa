'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import LoadingScreen from '../components/LoadingScreen';

const RegisterPage = dynamic(() => import('./register/page'), {
  ssr: false,
  loading: () => <LoadingScreen message="Loading GoReflexa..." />,
});

/**
 * Root entry point for the actual GoReflexa user application (https://app.goreflexa.com).
 * Launch flow:
 * 1. Returning users with active session -> Directed straight to authenticated /dashboard.
 * 2. First-time users -> Direct access to the real GoReflexa registration page.
 * 3. Never renders promotional marketing or pricing pages inside the user application.
 */
export default function AppRootPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      if (token) {
        router.replace('/dashboard');
        return;
      }
    } catch (e) {
      // Storage access error fallback
    }
    setCheckingSession(false);
  }, [router]);

  if (checkingSession) {
    return <LoadingScreen message="Initializing session..." />;
  }

  // First-time users open the actual registration page directly
  return <RegisterPage />;
}
