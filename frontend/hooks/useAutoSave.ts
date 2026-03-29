/**
 * @file hooks/useAutoSave.ts
 *
 * Auto-save hook for the Profile Architect page.
 *
 * Logic:
 *  1. Watches `hasUnsavedChanges` from the Zustand store.
 *  2. When true, schedules a debounced PUT /profile after DEBOUNCE_MS.
 *  3. If a save is already in-flight, queues one retry for after it finishes
 *     (prevents parallel writes that could corrupt server state).
 *  4. Exposes `saveStatus` for the Sticky Bar UI.
 */

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useAppStore } from "@/stores/useAppStore";

export type SaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

const DEBOUNCE_MS = 3_000;
const SAVED_LINGER_MS = 2_000;
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/**
 * @param getProfilePayload - Callback that returns the current complete profile
 *   data to send. Called at save-time (not at hook-mount) so it always uses
 *   the freshest state.
 */
export function useAutoSave(getProfilePayload: () => unknown) {
  const hasUnsavedChanges = useAppStore((s) => s.hasUnsavedChanges);
  const setHasUnsavedChanges = useAppStore((s) => s.setHasUnsavedChanges);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");

  // Refs — mutations never trigger re-renders
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingRef = useRef(false);
  const retryAfterSaveRef = useRef(false);
  // Stable ref to always read the latest payload callback
  const getPayloadRef = useRef(getProfilePayload);
  useEffect(() => {
    getPayloadRef.current = getProfilePayload;
  }, [getProfilePayload]);

  const doSave = useCallback(async () => {
    // Another save already running — mark a retry and bail
    if (isSavingRef.current) {
      retryAfterSaveRef.current = true;
      return;
    }

    isSavingRef.current = true;
    setSaveStatus("saving");

    try {
      const payload = getPayloadRef.current();
      const res = await fetch(`${API_BASE_URL}/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      setHasUnsavedChanges(false);
      setSaveStatus("saved");

      // Auto-collapse the bar after 2 s
      setTimeout(() => setSaveStatus("idle"), SAVED_LINGER_MS);
    } catch (err) {
      console.error("[useAutoSave] Save failed:", err);
      setSaveStatus("error");
    } finally {
      isSavingRef.current = false;

      // Process the queued retry, if any
      if (retryAfterSaveRef.current) {
        retryAfterSaveRef.current = false;
        doSave();
      }
    }
  }, [setHasUnsavedChanges]);

  // Watch the dirty flag — arm/reset the debounce timer on each change
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    setSaveStatus("pending");

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(doSave, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [hasUnsavedChanges, doSave]);

  // Warn the user before closing the tab with unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedChanges]);

  // Fire-and-forget save on unmount (tab switch / route change)
  useEffect(() => {
    return () => {
      // Read the latest value via the store to avoid stale closure
      const dirty = useAppStore.getState().hasUnsavedChanges;
      if (!dirty) return;

      const payload = getPayloadRef.current();
      fetch(`${API_BASE_URL}/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {
        // Best-effort — navigation is already happening
      });
    };
  }, []);

  return { saveStatus };
}
