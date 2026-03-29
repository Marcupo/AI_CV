"use client";

import { useEffect, useRef } from "react";
import { useAppStore } from "@/stores/useAppStore";
import type { AgentStatusEvent } from "@/types/cv-generator";

/**
 * SSE hook — connects to the backend agent stream when `sseClientId` is set.
 * Dispatches both status *and* message updates to the Zustand store.
 * Automatically closes the EventSource on unmount or when clientId is cleared.
 */
export function useAgentStream() {
  const sseClientId = useAppStore((s) => s.sseClientId);
  const updateAgentStatus = useAppStore((s) => s.updateAgentStatus);
  const updateAgentMessage = useAppStore((s) => s.updateAgentMessage);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!sseClientId) {
      // No active client → ensure any leftover connection is closed
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      return;
    }

    const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
    const es = new EventSource(`${API_BASE_URL}/generate-cv/stream/${sseClientId}`);
    esRef.current = es;

    es.onopen = () => {
      console.log("[SSE] ✅ Connection opened for client:", sseClientId);
      useAppStore.setState({ isSseConnected: true });
    };

    es.onmessage = (event) => {
      try {
        const data: AgentStatusEvent = JSON.parse(event.data);
        console.log("[SSE] →", data.agent, data.state, data.message ?? "");

        // Update status (always)
        updateAgentStatus(data.agent, data.state);

        // Update message if provided
        if (data.message) {
          updateAgentMessage(data.agent, data.message);
        }
      } catch (err) {
        console.warn("[SSE] ⚠ Failed to parse event.data:", event.data, err);
      }
    };

    es.onerror = () => {
      // Connection lost or stream ended — close gracefully
      es.close();
      esRef.current = null;
      useAppStore.setState({ isSseConnected: false });
    };

    return () => {
      es.close();
      esRef.current = null;
      useAppStore.setState({ isSseConnected: false });
    };
  }, [sseClientId, updateAgentStatus, updateAgentMessage]);
}
