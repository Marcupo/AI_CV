import type {
  Application,
  ApplicationCreate,
  ApplicationUpdate,
  EmailRecord,
  TrackerAnalysisResponse,
} from "@/types/application-tracker";
import type { AppStateCreator, TrackerSlice } from "../types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const createTrackerSlice: AppStateCreator<TrackerSlice> = (set) => ({
  applications: [],
  isLoadingTracker: false,
  applicationEmails: {},
  isUploadingEmail: false,

  // AI Advice state
  trackerAnalysis: null,
  isAnalyzingTracker: false,
  trackerAnalysisError: null,

  fetchApplications: async () => {
    set({ isLoadingTracker: true });
    try {
      const res = await fetch(`${API_BASE}/applications`);
      if (!res.ok) throw new Error(`GET /applications failed: ${res.status}`);
      const data: Application[] = await res.json();
      set({ applications: data });
    } catch (err) {
      console.error("[TrackerSlice] fetchApplications error:", err);
    } finally {
      set({ isLoadingTracker: false });
    }
  },

  addApplication: async (payload: ApplicationCreate) => {
    try {
      const res = await fetch(`${API_BASE}/applications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`POST /applications failed: ${res.status}`);
      const created: Application = await res.json();
      set((state) => ({
        applications: [created, ...state.applications],
      }));
      return created;
    } catch (err) {
      console.error("[TrackerSlice] addApplication error:", err);
      throw err;
    }
  },

  updateApplication: async (id: string, payload: ApplicationUpdate) => {
    try {
      const res = await fetch(`${API_BASE}/applications/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok)
        throw new Error(`PUT /applications/${id} failed: ${res.status}`);
      const updated: Application = await res.json();
      set((state) => ({
        applications: state.applications.map((app) =>
          app.id === id ? updated : app
        ),
      }));
      return updated;
    } catch (err) {
      console.error("[TrackerSlice] updateApplication error:", err);
      throw err;
    }
  },

  removeApplication: async (id: string) => {
    try {
      const res = await fetch(`${API_BASE}/applications/${id}`, {
        method: "DELETE",
      });
      if (!res.ok)
        throw new Error(`DELETE /applications/${id} failed: ${res.status}`);
      set((state) => ({
        applications: state.applications.filter((app) => app.id !== id),
      }));
    } catch (err) {
      console.error("[TrackerSlice] removeApplication error:", err);
      throw err;
    }
  },

  fetchEmails: async (appId: string) => {
    try {
      const res = await fetch(`${API_BASE}/applications/${appId}/emails`);
      if (!res.ok)
        throw new Error(`GET /applications/${appId}/emails failed: ${res.status}`);
      const data: EmailRecord[] = await res.json();
      set((state) => ({
        applicationEmails: { ...state.applicationEmails, [appId]: data },
      }));
    } catch (err) {
      console.error("[TrackerSlice] fetchEmails error:", err);
    }
  },

  uploadEmail: async (appId: string, file: File) => {
    set({ isUploadingEmail: true });
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`${API_BASE}/applications/${appId}/emails`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const detail = await res.text();
        throw new Error(`POST /applications/${appId}/emails failed: ${res.status} — ${detail}`);
      }
      const created: EmailRecord = await res.json();
      set((state) => {
        const existing = state.applicationEmails[appId] || [];
        return {
          applicationEmails: {
            ...state.applicationEmails,
            [appId]: [created, ...existing],
          },
        };
      });
    } catch (err) {
      console.error("[TrackerSlice] uploadEmail error:", err);
      throw err;
    } finally {
      set({ isUploadingEmail: false });
    }
  },

  analyzeTrackerData: async () => {
    set({ isAnalyzingTracker: true, trackerAnalysisError: null, trackerAnalysis: null });
    try {
      const res = await fetch(`${API_BASE}/applications/analyze-tracker`, {
        method: "POST",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
        throw new Error(body.detail || `HTTP ${res.status}`);
      }
      const data: TrackerAnalysisResponse = await res.json();
      set({ trackerAnalysis: data });
    } catch (err: any) {
      console.error("[TrackerSlice] analyzeTrackerData error:", err);
      set({ trackerAnalysisError: err.message || "Erreur inconnue" });
    } finally {
      set({ isAnalyzingTracker: false });
    }
  },
});
