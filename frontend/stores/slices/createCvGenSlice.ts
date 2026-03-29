/**
 * @file stores/slices/createCvGenSlice.ts
 *
 * CvGenSlice — CV generation session state + SSE agent tracking.
 * SSE fields (sseClientId, agentStatuses, agentMessages, isSseConnected) are
 * volatile and excluded from localStorage persistence via partialize in useAppStore.
 */

import type { AgentIdentifier, AgentState } from '@/types/cv-generator';
import type { AppStateCreator, CvGenSlice } from '../types';

const AGENT_IDS: AgentIdentifier[] = [
  'architect',
  'writer',
  'auditor',
  'interrogator',
  'gatekeeper',
  'interviewer',
];

const DEFAULT_AGENT_STATUSES: Record<AgentIdentifier, AgentState> = {
  architect: 'pending',
  writer: 'pending',
  auditor: 'pending',
  interrogator: 'pending',
  gatekeeper: 'pending',
  interviewer: 'pending',
};

const DEFAULT_AGENT_MESSAGES: Record<AgentIdentifier, string> = {
  architect: '',
  writer: '',
  auditor: '',
  interrogator: '',
  gatekeeper: '',
  interviewer: '',
};

export const createCvGenSlice: AppStateCreator<CvGenSlice> = (set) => ({
  cvGenSessionId: null,

  sseClientId: null,
  agentStatuses: { ...DEFAULT_AGENT_STATUSES },
  agentMessages: { ...DEFAULT_AGENT_MESSAGES },
  isSseConnected: false,

  setSseClientId: (id) => set({ sseClientId: id }),

  updateAgentStatus: (agent, state) =>
    set((prev) => ({
      agentStatuses: { ...prev.agentStatuses, [agent]: state },
    })),

  updateAgentMessage: (agent, message) =>
    set((prev) => ({
      agentMessages: { ...prev.agentMessages, [agent]: message },
    })),

  resetAgentStatuses: () =>
    set({
      agentStatuses: { ...DEFAULT_AGENT_STATUSES },
      agentMessages: { ...DEFAULT_AGENT_MESSAGES },
      isSseConnected: false,
      sseClientId: null,
    }),
});
