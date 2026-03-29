/**
 * @file stores/useAppStore.ts
 *
 * Combined Zustand store — merges 5 slices via the Slices pattern.
 * Replaces the former monolithic `useProfileStore`.
 *
 * Persistence: only business data is saved to localStorage.
 * Volatile fields (`documents`, `isTyping`, `cvGenSessionId`) are excluded.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AppStore } from './types';
import { createProfileSlice } from './slices/createProfileSlice';
import { createCompassSlice } from './slices/createCompassSlice';
import { createChatSlice } from './slices/createChatSlice';
import { createCvGenSlice } from './slices/createCvGenSlice';
import { createTrackerSlice } from './slices/createTrackerSlice';

export const useAppStore = create<AppStore>()(
  persist(
    (...a) => ({
      ...createProfileSlice(...a),
      ...createCompassSlice(...a),
      ...createChatSlice(...a),
      ...createCvGenSlice(...a),
      ...createTrackerSlice(...a),
    }),
    {
      name: 'superapp-profile-store',
      storage: createJSONStorage(() => localStorage),
      // Persist only serializable business data
      partialize: (state) => ({
        skills: state.skills,
        interviews: state.interviews,
        pendingSuggestions: state.pendingSuggestions,
        preferences: state.preferences,
      }),
    }
  )
);
