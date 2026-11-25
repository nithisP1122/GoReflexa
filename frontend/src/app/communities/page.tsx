'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function CommunitiesRedirectContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'huddles');
    router.replace(`/messages?${params.toString()}`);
  }, [router, searchParams]);

  return (
    <div className="min-h-screen bg-[#0B0B0C] flex items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
    </div>
  );
}

export default function CommunitiesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B0B0C] flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
        </div>
      }
    >
      <CommunitiesRedirectContent />
    </Suspense>
  );
}
