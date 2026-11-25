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
    <div className="min-h-screen bg-[#0B0B0C] text-white selection:bg-[#A63D46] selection:text-white flex items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
    </div>
  );
}
