'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../../context/AuthContext';
import { communityService, Community } from '../../../../services/communityService';
import { getMediaUrl, getDefaultAvatar } from '../../../../utils/media';
import { Users, ArrowRight, ShieldCheck, Globe, Lock, AlertCircle, Sparkles } from 'lucide-react';
import LoadingScreen from '../../../../components/LoadingScreen';

export default function JoinCommunityInvitePage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const inviteCode = params?.inviteCode as string;

  const [community, setCommunity] = useState<Community | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!inviteCode) return;
    loadCommunityPreview();
  }, [inviteCode]);

  const loadCommunityPreview = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await communityService.getCommunityByInviteCode(inviteCode);
      const preview = res.data?.community || res.data;
      if (res.success && preview && preview.name) {
        setCommunity(preview);
      } else {
        setError(res.message || 'Invalid or expired Huddle invitation code.');
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'This Huddle invitation code is invalid, expired, or has been revoked.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    if (!isAuthenticated) {
      router.push(`/login?returnUrl=${encodeURIComponent(`/communities/join/${inviteCode}`)}`);
      return;
    }

    try {
      setJoining(true);
      const res = await communityService.joinCommunityViaInvite(inviteCode);
      const joined = res.data?.community || res.data;
      if (res.success && joined?.slug) {
        router.push(`/communities/${joined.slug}`);
      } else if (community?.slug) {
        router.push(`/communities/${community.slug}`);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to join Huddle.');
    } finally {
      setJoining(false);
    }
  };

  if (isLoading || loading) {
    return <LoadingScreen message="Validating Huddle invite..." />;
  }

  if (error || !community) {
    return (
      <div className="min-h-screen bg-[#0B0B0C] text-white selection:bg-[#A63D46] selection:text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#141416] border border-[#2C2D31] rounded-3xl p-8 shadow-xl text-center">
          <div className="h-14 w-14 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-500 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-extrabold text-white mb-2">
            Huddle Invite Expired or Invalid
          </h2>
          <p className="text-xs text-[#8A8D93] mb-6 leading-relaxed">
            {error || 'This Huddle invite link might have been revoked by the Huddle Owner or never existed.'}
          </p>
          <Link
            href="/messages?tab=huddles"
            className="inline-flex items-center justify-center px-6 py-3 rounded-2xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow text-xs font-bold shadow-md hover:opacity-90 transition"
          >
            Go to Messages &amp; Huddles
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white selection:bg-[#A63D46] selection:text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#141416] border border-[#2C2D31] rounded-3xl overflow-hidden shadow-2xl transition">
        {/* Cover image banner */}
        <div className="h-32 w-full bg-linear-to-r from-[#A63D46]/20 to-[#B64B54]/20 relative overflow-hidden">
          {community.coverImage && (
            <img
              src={getMediaUrl(community.coverImage)}
              alt="Huddle Cover"
              className="h-full w-full object-cover"
            />
          )}
        </div>

        {/* Content */}
        <div className="p-6 relative pt-0">
          {/* Avatar */}
          <div className="-mt-12 mb-3 flex items-end justify-between">
            <img
              src={
                community.avatar
                  ? getMediaUrl(community.avatar)
                  : getDefaultAvatar(community.name)
              }
              alt={community.name}
              className="h-20 w-20 rounded-2xl border-4 border-white dark:border-[#141416] shadow-lg object-cover bg-white"
            />
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#141416] text-[#A63D46] flex items-center gap-1">
              <Users className="h-3 w-3" />
              {community.membersCount} {community.membersCount === 1 ? 'member' : 'members'}
            </span>
          </div>

          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A63D46]">
              {community.category}
            </span>
            <span className="text-gray-300 dark:text-gray-700">•</span>
            <span className="text-[11px] text-[#8A8D93] flex items-center gap-1">
              <Users className="h-3 w-3 text-[#A63D46]" /> Friends-Only Huddle
            </span>
          </div>

          <h1 className="text-xl font-extrabold text-white">
            {community.name}
          </h1>

          <p className="text-xs text-[#8A8D93] mt-2 leading-relaxed">
            {community.description || 'Join this Huddle to participate in official announcements on Huddle Board and collective group discussions in Huddle Chat.'}
          </p>

          {/* Owner badge */}
          {community.creator && (
            <div className="mt-4 p-3 rounded-2xl bg-[#141416] border border-[#2C2D31] flex items-center gap-2.5">
              <img
                src={
                  community.creator.avatar
                    ? getMediaUrl(community.creator.avatar)
                    : getDefaultAvatar(community.creator.name)
                }
                alt={community.creator.name}
                className="h-8 w-8 rounded-full object-cover"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  Created by {community.creator.name} (Huddle Owner)
                </p>
                <p className="text-[10px] text-[#8A8D93] truncate">
                  @{community.creator.username}
                </p>
              </div>
            </div>
          )}

          {/* Action button */}
          <div className="mt-6">
            <button
              type="button"
              onClick={handleJoin}
              disabled={joining}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-[#A63D46] to-[#B64B54] hover:opacity-90 text-white shadow-glow rounded-2xl text-xs font-bold shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {joining ? (
                'Joining Huddle...'
              ) : (
                <>
                  <span>Join {community.name}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
