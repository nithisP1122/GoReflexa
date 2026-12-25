'use client';

import React, { useEffect, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { isAccountActivatedUser } from '../../utils/roleUtils';
import { MomentsExperience } from '../../components/moments/MomentsExperience';
import { StoryGroup } from '../../services/storyService';
import LoadingScreen from '../../components/LoadingScreen';

const MomentViewerModal = dynamic(
  () => import('../../components/moments/MomentViewerModal').then((m) => m.MomentViewerModal),
  { ssr: false }
);
const CaptureMomentModal = dynamic(
  () => import('../../components/moments/CaptureMomentModal').then((m) => m.CaptureMomentModal),
  { ssr: false }
);
const MyMomentsModal = dynamic(
  () => import('../../components/moments/MyMomentsModal').then((m) => m.MyMomentsModal),
  { ssr: false }
);

export default function MomentsPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const isActivated = isAccountActivatedUser(user);

  const [isCaptureMomentOpen, setIsCaptureMomentOpen] = useState(false);
  const [isMyMomentsOpen, setIsMyMomentsOpen] = useState(false);
  const [activeMomentGroup, setActiveMomentGroup] = useState<StoryGroup | null>(null);
  const [allMomentGroups, setAllMomentGroups] = useState<StoryGroup[]>([]);
  const [initialMomentId, setInitialMomentId] = useState<string | null>(null);
  const [isMomentViewerOpen, setIsMomentViewerOpen] = useState(false);
  const [viewedMomentIds, setViewedMomentIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const handleMomentViewed = useCallback((momentId: string) => {
    setViewedMomentIds((prev) => {
      if (prev.has(momentId)) return prev;
      const next = new Set(prev);
      next.add(momentId);
      return next;
    });
  }, []);

  const openCaptureMoment = () => {
    if (!isActivated) {
      const reason = user?.subscriptionStatus === 'expired' ? 'expired' : 'feed';
      router.push(`/payment?reason=${reason}&next=/moments`);
      return;
    }
    setIsCaptureMomentOpen(true);
  };

  if (isLoading || !isAuthenticated) {
    return <LoadingScreen message="Loading Moments..." />;
  }

  return (
    <div className="min-h-screen bg-[#091D1B]">
      <MomentsExperience
        showBlurredBackdrop={false}
        viewedMomentIds={viewedMomentIds}
        onClose={() => router.push('/feed')}
        onOpenCaptureMoment={openCaptureMoment}
        onOpenMyMomentsProfile={() => setIsMyMomentsOpen(true)}
        onOpenMomentViewer={(group, orderedGroups) => {
          setAllMomentGroups(orderedGroups);
          setInitialMomentId(null);
          setActiveMomentGroup(group);
          setIsMomentViewerOpen(true);
        }}
      />

      {isCaptureMomentOpen && (
        <CaptureMomentModal
          isOpen={isCaptureMomentOpen}
          onClose={() => setIsCaptureMomentOpen(false)}
          onOpenMyMomentsProfile={() => {
            setIsCaptureMomentOpen(false);
            setIsMyMomentsOpen(true);
          }}
          onMomentCreated={() => {
            setIsCaptureMomentOpen(false);
            window.dispatchEvent(new CustomEvent('goreflexa_moment_created'));
          }}
        />
      )}

      {isMyMomentsOpen && (
        <MyMomentsModal
          isOpen={isMyMomentsOpen}
          onClose={() => setIsMyMomentsOpen(false)}
          onOpenCaptureMoment={openCaptureMoment}
          onOpenMomentViewer={(ownGroup, storyId) => {
            setAllMomentGroups([ownGroup]);
            setInitialMomentId(storyId);
            setActiveMomentGroup(ownGroup);
            setIsMomentViewerOpen(true);
          }}
        />
      )}

      {isMomentViewerOpen && activeMomentGroup && (
        <MomentViewerModal
          isOpen={isMomentViewerOpen}
          onClose={() => {
            setIsMomentViewerOpen(false);
            setActiveMomentGroup(null);
            setInitialMomentId(null);
          }}
          momentGroup={activeMomentGroup}
          allGroups={allMomentGroups}
          initialStoryId={initialMomentId}
          onSwitchGroup={(nextGroup) => {
            setInitialMomentId(null);
            setActiveMomentGroup(nextGroup);
          }}
          onMomentViewed={handleMomentViewed}
          onMomentDeleted={() => {
            window.dispatchEvent(new Event('goreflexa_moment_updated'));
          }}
        />
      )}
    </div>
  );
}
