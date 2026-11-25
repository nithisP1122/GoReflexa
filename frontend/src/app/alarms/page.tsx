'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoadingScreen from '../../components/LoadingScreen';

export default function AlarmsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/habits?panel=alarms');
  }, [router]);

  return <LoadingScreen message="Opening Alarms in My Habits..." />;
}
