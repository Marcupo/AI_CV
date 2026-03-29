/// <reference types="@testing-library/jest-dom" />
/**
 * @file ProposalCardUI.test.tsx
 *
 * Suite : Composant ProposalCardUI
 *
 * Couverture :
 *   1. Rendu d'une carte de type "location" avec les bonnes informations
 *   2. Rendu du badge de type localisé (fr / en)
 *   3. Affichage des boutons Accept / Reject uniquement si status === "pending"
 *   4. Appel des callbacks onAccept et onReject au clic
 *   5. Masquage des boutons pour une carte status === "accepted"
 *   6. Rendu de l'emoji de la carte quand il est fourni
 *   7. ProposalType "location" doit avoir un TYPE_CONFIG valide (guard de config)
 */

import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProposalCardUI from "../ProposalCardUI";
import { TYPE_CONFIG } from "../types";
import type { ProposalCard, ProposalType } from "../types";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function makeCard(overrides: Partial<ProposalCard> = {}): ProposalCard {
  return {
    id: "card-test-1",
    type: "location",
    title: "Lausanne",
    description: "Lieu cible",
    raw: { data: { name: "Lausanne" } },
    status: "pending",
    emoji: "📍",
    ...overrides,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("ProposalCardUI", () => {
  const onAccept = jest.fn();
  const onReject = jest.fn();

  beforeEach(() => {
    onAccept.mockClear();
    onReject.mockClear();
  });

  // ── 1. Rendu d'une carte "location" ─────────────────────────────────────────
  it("affiche le nom de la location dans la carte", () => {
    render(
      <ProposalCardUI
        card={makeCard()}
        onAccept={onAccept}
        onReject={onReject}
        lang="fr"
      />
    );
    expect(screen.getByText("Lausanne")).toBeInTheDocument();
  });

  it("affiche la catégorie si elle est présente dans card.raw.data", () => {
    const card = makeCard({
      raw: { data: { name: "Lausanne", category: "Suisse Romande" } },
    });
    render(
      <ProposalCardUI card={card} onAccept={onAccept} onReject={onReject} lang="fr" />
    );
    expect(screen.getByText("Suisse Romande")).toBeInTheDocument();
  });

  // ── 2. Badge de type localisé ────────────────────────────────────────────────
  it("affiche le badge 'Lieu' en français pour le type location", () => {
    render(
      <ProposalCardUI
        card={makeCard()}
        onAccept={onAccept}
        onReject={onReject}
        lang="fr"
      />
    );
    // TYPE_CONFIG.location.labelFr = "Lieu"
    expect(screen.getByText("Lieu")).toBeInTheDocument();
  });

  it("affiche le badge 'Location' en anglais pour le type location", () => {
    render(
      <ProposalCardUI
        card={makeCard()}
        onAccept={onAccept}
        onReject={onReject}
        lang="en"
      />
    );
    // TYPE_CONFIG.location.label = "Location"
    expect(screen.getByText("Location")).toBeInTheDocument();
  });

  // ── 3. Boutons Accept/Reject uniquement si status === "pending" ──────────────
  it("affiche les boutons Valider et Rejeter quand la carte est 'pending'", () => {
    render(
      <ProposalCardUI
        card={makeCard({ status: "pending" })}
        onAccept={onAccept}
        onReject={onReject}
        lang="fr"
      />
    );
    expect(screen.getByText("Valider")).toBeInTheDocument();
  });

  it("n'affiche PAS les boutons d'action quand la carte est 'accepted'", () => {
    render(
      <ProposalCardUI
        card={makeCard({ status: "accepted" })}
        onAccept={onAccept}
        onReject={onReject}
        lang="fr"
      />
    );
    expect(screen.queryByText("Valider")).not.toBeInTheDocument();
    expect(screen.queryByText("Accept")).not.toBeInTheDocument();
  });

  // ── 4. Callbacks onAccept / onReject ─────────────────────────────────────────
  it("appelle onAccept au clic sur le bouton Valider", async () => {
    const user = userEvent.setup();
    render(
      <ProposalCardUI
        card={makeCard()}
        onAccept={onAccept}
        onReject={onReject}
        lang="fr"
      />
    );
    await user.click(screen.getByText("Valider"));
    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it("appelle onReject au clic sur le bouton de rejet (croix)", async () => {
    const user = userEvent.setup();
    render(
      <ProposalCardUI
        card={makeCard()}
        onAccept={onAccept}
        onReject={onReject}
        lang="fr"
      />
    );
    // Le bouton de rejet est une icône X — on cible par role="button" dans le groupe d'actions
    const buttons = screen.getAllByRole("button");
    // Le 2e bouton dans la carte pending est le bouton de rejet
    const rejectBtn = buttons.find((btn) => !btn.textContent?.includes("Valider") && !btn.textContent?.includes("Accept"));
    expect(rejectBtn).toBeDefined();
    await user.click(rejectBtn!);
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  // ── 5. Carte animating-out ───────────────────────────────────────────────────
  it("n'affiche pas les boutons quand status === 'animating-out'", () => {
    render(
      <ProposalCardUI
        card={makeCard({ status: "animating-out" })}
        onAccept={onAccept}
        onReject={onReject}
        lang="fr"
      />
    );
    expect(screen.queryByText("Valider")).not.toBeInTheDocument();
  });

  // ── 6. Rendu de l'emoji ──────────────────────────────────────────────────────
  it("affiche l'emoji de la carte quand il est fourni", () => {
    render(
      <ProposalCardUI
        card={makeCard({ emoji: "📍" })}
        onAccept={onAccept}
        onReject={onReject}
        lang="fr"
      />
    );
    expect(screen.getByText("📍")).toBeInTheDocument();
  });

  // ── 7. Guard de configuration TYPE_CONFIG ────────────────────────────────────
  describe("TYPE_CONFIG guard pour ProposalType exhaustif", () => {
    const ALL_PROPOSAL_TYPES: ProposalType[] = [
      "skill", "language", "experience", "education",
      "project", "hobby", "location",
    ];

    it.each(ALL_PROPOSAL_TYPES)(
      'TYPE_CONFIG["%s"] doit exister et avoir icon, label, labelFr, color, bg',
      (type) => {
        const cfg = TYPE_CONFIG[type];
        expect(cfg).toBeDefined();
        expect(cfg.icon).toBeDefined();
        expect(typeof cfg.label).toBe("string");
        expect(typeof cfg.labelFr).toBe("string");
        expect(typeof cfg.color).toBe("string");
        expect(typeof cfg.bg).toBe("string");
      }
    );

    it('TYPE_CONFIG["location"] doit avoir labelFr === "Lieu"', () => {
      expect(TYPE_CONFIG.location.labelFr).toBe("Lieu");
    });

    it('TYPE_CONFIG["location"] doit avoir label === "Location"', () => {
      expect(TYPE_CONFIG.location.label).toBe("Location");
    });
  });
});
