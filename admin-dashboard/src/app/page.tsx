'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../context/AdminAuthContext';
import { BrandLogo } from '../components/BrandLogo';

export default function AdminRootPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAdminAuth();

  useEffect(() => {
    if (!isLoading) {
      if (isAuthenticated) {
        router.replace('/dashboard');
      } else {
        router.replace('/login');
      }
    }
  }, [isLoading, isAuthenticated, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B0B0C] p-4 text-white font-sans">
      <div className="flex flex-col items-center space-y-4 text-center">
        <BrandLogo size="lg" className="animate-pulse" />
        <div className="flex items-center space-x-2 text-sm font-semibold text-[#8A8D93]">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#A63D46] border-t-transparent" />
          <span>Connecting to GoReflexa Admin Portal...</span>
        </div>
      </div>
    </div>
  );
}
