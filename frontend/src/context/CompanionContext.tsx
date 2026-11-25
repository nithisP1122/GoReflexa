'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  CompanionCelebration,
  CompanionCelebrationType,
} from '../components/companion/CompanionCelebration';
import { useAuth } from './AuthContext';
import { isCompanionActive } from '../utils/companionUtils';

interface CompanionCelebrationState {
  isOpen: boolean;
  type: CompanionCelebrationType;
  habitName?: string;
  points?: number;
  reason?: string;
}

interface CompanionContextType {
  triggerWelcome: () => void;
  celebrateHabitCreated: (habitName: string) => void;
  celebrateApproval: (habitName: string, points?: number) => void;
  showProofSubmitted: (habitName: string) => void;
  showProofRejected: (habitName: string, reason?: string) => void;
  closeCelebration: () => void;
}

const CompanionContext = createContext<CompanionContextType | undefined>(undefined);

export const CompanionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [celebration, setCelebration] = useState<CompanionCelebrationState>({
    isOpen: false,
    type: 'welcome',
    habitName: undefined,
    points: 10,
    reason: undefined,
  });

  // Optional: trigger welcome once per browser session if companion is active
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isAuthenticated && user && isCompanionActive(user)) {
      const userId = user.id || (user as any)._id || 'me';
      const welcomedKey = `goreflexa_welcomed_${userId}_${new Date().toDateString()}`;
      const alreadyWelcomed = sessionStorage.getItem(welcomedKey);
      if (!alreadyWelcomed) {
        sessionStorage.setItem(welcomedKey, 'true');
        // Gentle initial welcome after a brief delay
        const timer = setTimeout(() => {
          setCelebration({
            isOpen: true,
            type: 'welcome',
          });
        }, 1200);
        return () => clearTimeout(timer);
      }
    }
  }, [isAuthenticated, user]);

  const triggerWelcome = () => {
    setCelebration({
      isOpen: true,
      type: 'welcome',
    });
  };

  const celebrateHabitCreated = (habitName: string) => {
    setCelebration({
      isOpen: true,
      type: 'habit_created',
      habitName,
    });
  };

  const celebrateApproval = (habitName: string, points: number = 10) => {
    setCelebration({
      isOpen: true,
      type: 'approval',
      habitName,
      points,
    });
  };

  const showProofSubmitted = (habitName: string) => {
    setCelebration({
      isOpen: true,
      type: 'proof_submitted',
      habitName,
    });
  };

  const showProofRejected = (habitName: string, reason?: string) => {
    setCelebration({
      isOpen: true,
      type: 'rejection',
      habitName,
      reason,
    });
  };

  const closeCelebration = () => {
    setCelebration((prev) => ({ ...prev, isOpen: false }));
  };

  return (
    <CompanionContext.Provider
      value={{
        triggerWelcome,
        celebrateHabitCreated,
        celebrateApproval,
        showProofSubmitted,
        showProofRejected,
        closeCelebration,
      }}
    >
      {children}
      <CompanionCelebration
        isOpen={celebration.isOpen}
        type={celebration.type}
        habitName={celebration.habitName}
        points={celebration.points}
        reason={celebration.reason}
        onClose={closeCelebration}
      />
    </CompanionContext.Provider>
  );
};

export const useCompanion = () => {
  const context = useContext(CompanionContext);
  if (!context) {
    throw new Error('useCompanion must be used within a CompanionProvider');
  }
  return context;
};
