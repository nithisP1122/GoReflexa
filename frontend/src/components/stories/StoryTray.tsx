'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Flame } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { storyService, StoryGroup } from '../../services/storyService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface StoryTrayProps {
  onOpenCreateStory: () => void;
  onOpenStoryViewer: (group: StoryGroup, index: number) => void;
}

export const StoryTray: React.FC<StoryTrayProps> = ({ onOpenCreateStory, onOpenStoryViewer }) => {
  const { user } = useAuth();
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const loadStories = async () => {
    try {
      setLoading(true);
      const res = await storyService.getActiveStories();
      if (res.success && res.data) {
        setStoryGroups(res.data.storyGroups || []);
      }
    } catch (err) {
      // non-blocking
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStories();
    window.addEventListener('goreflexa_story_created', loadStories);
    return () => window.removeEventListener('goreflexa_story_created', loadStories);
  }, []);

  const myGroup = storyGroups.find((g) => g.user._id === (user?.id || (user as any)?._id));
  const otherGroups = storyGroups.filter((g) => g.user._id !== (user?.id || (user as any)?._id));

  return (
    <div className="w-full bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-3.5 mb-6 shadow-card transition-colors">
      <div className="flex items-center space-x-4 overflow-x-auto no-scrollbar py-1">
        {/* User's Own Story Button / Circle */}
        <div className="flex flex-col items-center flex-shrink-0 cursor-pointer group">
          <div className="relative">
            <div
              onClick={() => {
                if (myGroup && myGroup.stories.length > 0) {
                  onOpenStoryViewer(myGroup, 0);
                } else {
                  onOpenCreateStory();
                }
              }}
              className={`h-16 w-16 rounded-full p-[2.5px] transition-transform duration-200 group-hover:scale-105 ${
                myGroup && myGroup.stories.length > 0
                  ? 'bg-gradient-to-tr from-[#174F4B] via-[#1F635D] to-[#1F635D] shadow-sm'
                  : 'border-2 border-dashed border-[#174F4B]/60 hover:border-[#174F4B]'
              }`}
            >
              <div className="h-full w-full rounded-full overflow-hidden bg-[#FAF7F0] border-2 border-[#FAF7F0]">
                <img
                  src={getMediaUrl(user?.avatar) || getDefaultAvatar(user?.name || 'You')}
                  alt={user?.name || 'Your story'}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            {/* Plus icon to add new story */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenCreateStory();
              }}
              aria-label="Add Story"
              className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white flex items-center justify-center border-2 border-[#FAF7F0] shadow-xs hover:scale-110 transition-transform"
            >
              <Plus className="h-3.5 w-3.5 stroke-[3]" />
            </button>
          </div>
          <span className="text-[11px] font-bold text-[#263746] mt-1.5 truncate max-w-[68px]">
            Your Story
          </span>
        </div>

        {/* Followed Users' Stories */}
        {otherGroups.map((group, idx) => (
          <div
            key={group.user._id}
            onClick={() => onOpenStoryViewer(group, idx + (myGroup ? 1 : 0))}
            className="flex flex-col items-center flex-shrink-0 cursor-pointer group"
          >
            <div
              className={`h-16 w-16 rounded-full p-[2.5px] transition-transform duration-200 group-hover:scale-105 ${
                group.hasUnviewed
                  ? 'bg-gradient-to-tr from-[#174F4B] via-[#1F635D] to-[#1F635D] shadow-sm'
                  : 'border-2 border-[#E3DDD0]'
              }`}
            >
              <div className="h-full w-full rounded-full overflow-hidden bg-[#FAF7F0] border-2 border-[#FAF7F0]">
                <img
                  src={getMediaUrl(group.user.avatar) || getDefaultAvatar(group.user.name)}
                  alt={group.user.name}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
            <span className="text-[11px] font-medium text-[#48565C] group-hover:text-[#263746] mt-1.5 truncate max-w-[68px]">
              {group.user.name.split(' ')[0]}
            </span>
          </div>
        ))}

        {!loading && otherGroups.length === 0 && (!myGroup || myGroup.stories.length === 0) && (
          <div className="flex items-center text-xs text-[#48565C] pl-2 font-medium">
            <span>Share a 24h photo or video story with your friends!</span>
          </div>
        )}
      </div>
    </div>
  );
};
