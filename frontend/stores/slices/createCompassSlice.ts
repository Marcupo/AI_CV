/**
 * @file stores/slices/createCompassSlice.ts
 *
 * CompassSlice — Career preferences (target positions, salary, locations…).
 * Placeholder for future centralisation — components currently use props.
 */

import { DEFAULT_CAREER_COMPASS } from '@/components/profile/CareerWidgets';
import type { AppStateCreator, CompassSlice } from '../types';

export const createCompassSlice: AppStateCreator<CompassSlice> = (set) => ({
  preferences: DEFAULT_CAREER_COMPASS,

  updatePreferences: (data) =>
    set((state) => ({
      preferences: { ...state.preferences, ...data },
    })),
});
