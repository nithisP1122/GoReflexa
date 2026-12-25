'use client';

import React, { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react';
import dynamic from 'next/dynamic';
import type { CompanionCelebrationType } from '../components/companion/CompanionCelebration';

const CompanionCelebration = dynamic(
  () =>
    import('../components/companion/CompanionCelebration').then(
      (m) => m.CompanionCelebration
    ),
  { ssr: false }
);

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
  const [celebration, setCelebration] = useState<CompanionCelebrationState>({
    isOpen: false,
    type: 'welcome',
    habitName: undefined,
    points: 10,
    reason: undefined,
  });

  const triggerWelcome = useCallback(() => {
    setCelebration({
      isOpen: true,
      type: 'welcome',
    });
  }, []);

  const celebrateHabitCreated = useCallback((habitName: string) => {
    setCelebration({
      isOpen: true,
      type: 'habit_created',
      habitName,
    });
  }, []);

  const celebrateApproval = useCallback((habitName: string, points: number = 10) => {
    setCelebration({
      isOpen: true,
      type: 'approval',
      habitName,
      points,
    });
  }, []);

  const showProofSubmitted = useCallback((habitName: string) => {
    setCelebration({
      isOpen: true,
      type: 'proof_submitted',
      habitName,
    });
  }, []);

  const showProofRejected = useCallback((habitName: string, reason?: string) => {
    setCelebration({
      isOpen: true,
      type: 'rejection',
      habitName,
      reason,
    });
  }, []);

  const closeCelebration = useCallback(() => {
    setCelebration((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const contextValue = useMemo<CompanionContextType>(
    () => ({
      triggerWelcome,
      celebrateHabitCreated,
      celebrateApproval,
      showProofSubmitted,
      showProofRejected,
      closeCelebration,
    }),
    [
      triggerWelcome,
      celebrateHabitCreated,
      celebrateApproval,
      showProofSubmitted,
      showProofRejected,
      closeCelebration,
    ]
  );

  return (
    <CompanionContext.Provider value={contextValue}>
      {children}
      {celebration.isOpen && (
        <CompanionCelebration
          isOpen={celebration.isOpen}
          type={celebration.type}
          habitName={celebration.habitName}
          points={celebration.points}
          reason={celebration.reason}
          onClose={closeCelebration}
        />
      )}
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
