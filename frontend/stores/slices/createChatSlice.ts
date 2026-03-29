/**
 * @file stores/slices/createChatSlice.ts
 *
 * ChatSlice — AI suggestion management.
 * Handles deduplication, accept, reject, and bulk clear.
 * Uses `get()` for future cross-slice access (e.g. update preferences on accept).
 */

import type { AppStateCreator, ChatSlice } from '../types';

export const createChatSlice: AppStateCreator<ChatSlice> = (set) => ({
  pendingSuggestions: [],
  isTyping: false,

  addPendingSuggestions: (suggestions) =>
    set((state) => ({
      pendingSuggestions: [
        ...state.pendingSuggestions,
        // Deduplicate by type + name
        ...suggestions.filter(
          (incoming) =>
            !state.pendingSuggestions.some(
              (existing) =>
                existing.type === incoming.type &&
                existing.data.name === incoming.data.name
            )
        ),
      ],
    })),

  acceptSuggestion: (suggestion) =>
    set((state) => ({
      pendingSuggestions: state.pendingSuggestions.filter(
        (s) =>
          !(s.type === suggestion.type && s.data.name === suggestion.data.name)
      ),
    })),

  rejectSuggestion: (suggestion) =>
    set((state) => ({
      pendingSuggestions: state.pendingSuggestions.filter(
        (s) =>
          !(s.type === suggestion.type && s.data.name === suggestion.data.name)
      ),
    })),

  clearSuggestions: () => set({ pendingSuggestions: [] }),
});
