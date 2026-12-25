'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AchievementsPage() {
  const router = useRouter();

  useEffect(() => {
    // Achievements feature retired - seamlessly route users to Dashboard
    router.replace('/dashboard');
  }, [router]);

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-white selection:bg-[#174F4B] selection:text-white flex items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
    </div>
  );
}
