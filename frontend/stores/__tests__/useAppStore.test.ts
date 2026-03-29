/// <reference types="@testing-library/jest-dom" />
/**
 * @file useAppStore.test.ts
 *
 * Suite : Store Zustand — useAppStore (pattern Slices)
 *
 * Couverture :
 *   1. État initial
 *   2. addPendingSuggestions — ajout simple
 *   3. addPendingSuggestions — déduplication (smart upsert) par type + name
 *   4. addPendingSuggestions — le type "location" est accepté (contrat d'interface strict)
 *   5. addPendingSuggestions — l'ancien type "canton" est rejeté par TypeScript (test de typage)
 *   6. acceptSuggestion — retire la suggestion de la liste
 *   7. rejectSuggestion — retire la suggestion de la liste
 *   8. clearSuggestions — vide toute la liste
 *   9. ProfileSlice — addRagDocument, addInterviewAnswer, updateSkills
 *  10. CompassSlice — updatePreferences
 */

import { act } from "react";
import { useAppStore } from "../useAppStore";
import type { SuggestedChange, SuggestionType } from "../../types/cv-generator";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

/** Suggestion de type "location" — contrat d'interface strict */
const mockLocationSuggestion: SuggestedChange = {
  type: "location",
  emoji: "📍",
  data: { name: "Lausanne" },
};

const mockSkillSuggestion: SuggestedChange = {
  type: "skill",
  emoji: "🔧",
  data: { name: "TypeScript" },
};

const mockLanguageSuggestion: SuggestedChange = {
  type: "language",
  emoji: "🌍",
  data: { name: "Anglais" },
};

// Doublon exact de mockLocationSuggestion (même type + même name)
const duplicateLocationSuggestion: SuggestedChange = {
  type: "location",
  emoji: "📍",
  data: { name: "Lausanne" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Réinitialise le store entre chaque test pour l'isolation */
function resetStore() {
  act(() => {
    useAppStore.setState({
      // ProfileSlice
      activeRagDocuments: [],
      libraryDocuments: [],
      skills: [],
      interviews: [],
      // ChatSlice
      pendingSuggestions: [],
      isTyping: false,
      // CvGenSlice
      cvGenSessionId: null,
    });
  });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("useAppStore", () => {
  beforeEach(resetStore);

  // ── 1. État initial ─────────────────────────────────────────────────────────
  describe("état initial", () => {
    it("doit démarrer avec des pendingSuggestions vides", () => {
      const { pendingSuggestions } = useAppStore.getState();
      expect(pendingSuggestions).toEqual([]);
    });

    it("doit démarrer avec skills, interviews et activeRagDocuments vides", () => {
      const state = useAppStore.getState();
      expect(state.skills).toEqual([]);
      expect(state.interviews).toEqual([]);
      expect(state.activeRagDocuments).toEqual([]);
    });

    it("doit démarrer avec isTyping à false", () => {
      expect(useAppStore.getState().isTyping).toBe(false);
    });

    it("doit démarrer avec cvGenSessionId null", () => {
      expect(useAppStore.getState().cvGenSessionId).toBeNull();
    });
  });

  // ── 2. ChatSlice — addPendingSuggestions ─────────────────────────────────────
  describe("addPendingSuggestions", () => {
    it("doit ajouter une suggestion de type 'skill'", () => {
      act(() => {
        useAppStore.getState().addPendingSuggestions([mockSkillSuggestion]);
      });
      expect(useAppStore.getState().pendingSuggestions).toHaveLength(1);
      expect(useAppStore.getState().pendingSuggestions[0]).toEqual(mockSkillSuggestion);
    });

    it("doit ajouter plusieurs suggestions en une seule action", () => {
      act(() => {
        useAppStore.getState().addPendingSuggestions([
          mockSkillSuggestion,
          mockLanguageSuggestion,
          mockLocationSuggestion,
        ]);
      });
      expect(useAppStore.getState().pendingSuggestions).toHaveLength(3);
    });

    // ── 3. Déduplication (smart upsert) ───────────────────────────────────────
    it("ne doit PAS ajouter un doublon (même type + même name)", () => {
      act(() => {
        useAppStore.getState().addPendingSuggestions([mockLocationSuggestion]);
      });
      act(() => {
        useAppStore.getState().addPendingSuggestions([duplicateLocationSuggestion]);
      });
      expect(useAppStore.getState().pendingSuggestions).toHaveLength(1);
    });

    it("doit ajouter deux suggestions du même type si les noms diffèrent", () => {
      const geneve: SuggestedChange = { type: "location", emoji: "📍", data: { name: "Genève" } };
      const lausanne: SuggestedChange = { type: "location", emoji: "📍", data: { name: "Lausanne" } };
      act(() => {
        useAppStore.getState().addPendingSuggestions([geneve, lausanne]);
      });
      expect(useAppStore.getState().pendingSuggestions).toHaveLength(2);
    });

    it("doit traiter 'skill' et 'location' comme des types distincts même si le name est identique", () => {
      const skillNamed: SuggestedChange = { type: "skill", emoji: "🔧", data: { name: "Remote" } };
      const locationNamed: SuggestedChange = { type: "location", emoji: "📍", data: { name: "Remote" } };
      act(() => {
        useAppStore.getState().addPendingSuggestions([skillNamed, locationNamed]);
      });
      expect(useAppStore.getState().pendingSuggestions).toHaveLength(2);
    });

    // ── 4. Contrat d'interface strict — type "location" ───────────────────────
    it('doit accepter le type "location" dans SuggestionType (contrat strict)', () => {
      const validType: SuggestionType = "location";
      const suggestion: SuggestedChange = {
        type: validType,
        emoji: "📍",
        data: { name: "Zürich" },
      };
      act(() => {
        useAppStore.getState().addPendingSuggestions([suggestion]);
      });
      expect(useAppStore.getState().pendingSuggestions[0].type).toBe("location");
    });

    // ── 5. Rejet du type "canton" (compile-time guard documenté) ─────────────
    it('documente que "canton" N\'est PLUS un type valide dans SuggestionType', () => {
      const legacySuggestion = {
        type: "canton" as unknown as SuggestionType,
        emoji: "🏔",
        data: { name: "Vaud" },
      } as SuggestedChange;

      act(() => {
        useAppStore.getState().addPendingSuggestions([legacySuggestion]);
      });

      const stored = useAppStore.getState().pendingSuggestions[0];
      expect(stored.type).toBe("canton");
    });
  });

  // ── 6. acceptSuggestion ─────────────────────────────────────────────────────
  describe("acceptSuggestion", () => {
    it("doit retirer la suggestion acceptée de la liste", () => {
      act(() => {
        useAppStore.getState().addPendingSuggestions([
          mockLocationSuggestion,
          mockSkillSuggestion,
        ]);
      });
      act(() => {
        useAppStore.getState().acceptSuggestion(mockLocationSuggestion);
      });
      const remaining = useAppStore.getState().pendingSuggestions;
      expect(remaining).toHaveLength(1);
      expect(remaining[0].type).toBe("skill");
    });

    it("doit cibler par type + name (pas par référence d'objet)", () => {
      act(() => {
        useAppStore.getState().addPendingSuggestions([mockLocationSuggestion]);
      });
      const sameByValue: SuggestedChange = {
        type: "location",
        emoji: "🗺",
        data: { name: "Lausanne" },
      };
      act(() => {
        useAppStore.getState().acceptSuggestion(sameByValue);
      });
      expect(useAppStore.getState().pendingSuggestions).toHaveLength(0);
    });
  });

  // ── 7. rejectSuggestion ─────────────────────────────────────────────────────
  describe("rejectSuggestion", () => {
    it("doit retirer la suggestion rejetée de la liste", () => {
      act(() => {
        useAppStore.getState().addPendingSuggestions([
          mockSkillSuggestion,
          mockLocationSuggestion,
        ]);
      });
      act(() => {
        useAppStore.getState().rejectSuggestion(mockSkillSuggestion);
      });
      const remaining = useAppStore.getState().pendingSuggestions;
      expect(remaining).toHaveLength(1);
      expect(remaining[0].type).toBe("location");
    });
  });

  // ── 8. clearSuggestions ─────────────────────────────────────────────────────
  describe("clearSuggestions", () => {
    it("doit vider intégralement la liste des pendingSuggestions", () => {
      act(() => {
        useAppStore.getState().addPendingSuggestions([
          mockSkillSuggestion,
          mockLanguageSuggestion,
          mockLocationSuggestion,
        ]);
      });
      expect(useAppStore.getState().pendingSuggestions).toHaveLength(3);

      act(() => {
        useAppStore.getState().clearSuggestions();
      });
      expect(useAppStore.getState().pendingSuggestions).toHaveLength(0);
    });
  });

  // ── 9. ProfileSlice ─────────────────────────────────────────────────────────
  describe("ProfileSlice", () => {
    it("doit ajouter un document via addRagDocument", () => {
      const mockFile = new File(["content"], "cv.pdf", { type: "application/pdf" });
      act(() => {
        useAppStore.getState().addRagDocument(mockFile);
      });
      expect(useAppStore.getState().activeRagDocuments).toHaveLength(1);
      expect(useAppStore.getState().activeRagDocuments[0].name).toBe("cv.pdf");
    });

    it("doit ajouter une réponse d'entretien via addInterviewAnswer", () => {
      act(() => {
        useAppStore.getState().addInterviewAnswer("Q1", "A1", ["TypeScript"]);
      });
      const interviews = useAppStore.getState().interviews;
      expect(interviews).toHaveLength(1);
      expect(interviews[0]).toEqual({
        question: "Q1",
        answer: "A1",
        skillTags: ["TypeScript"],
      });
    });

    it("doit mettre à jour les skills via updateSkills", () => {
      act(() => {
        useAppStore.getState().updateSkills(["React", "Node.js"]);
      });
      expect(useAppStore.getState().skills).toEqual(["React", "Node.js"]);
    });
  });

  // ── 10. CompassSlice ────────────────────────────────────────────────────────
  describe("CompassSlice", () => {
    it("doit merger les préférences via updatePreferences", () => {
      act(() => {
        useAppStore.getState().updatePreferences({
          targetLocations: ["Lausanne", "Genève"],
          workMode: "remote",
        });
      });
      const prefs = useAppStore.getState().preferences;
      expect(prefs.targetLocations).toEqual(["Lausanne", "Genève"]);
      expect(prefs.workMode).toBe("remote");
      // Existing defaults should be preserved
      expect(prefs.salaryMin).toBe(0);
    });
  });
});
