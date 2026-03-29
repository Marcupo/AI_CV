/// <reference types="@testing-library/jest-dom" />
/**
 * @file ProfileAIAssistant.test.tsx
 *
 * Suite : Composant parent ProfileAIAssistant — Tests d'intégration UI
 *
 * Stratégie de mock :
 *  - On mock `useProfileChat` pour injecter un état contrôlé
 *    (les tests ne testent PAS la logique du hook, seulement le rendu du composant parent)
 *  - On mock `fetch` globalement pour éviter les requêtes réseau réelles
 *  - lucide-react icons sont rendus en SVG via jsdom, pas besoin de mock
 *
 * Couverture :
 *   1. Rendu sans crash avec les props minimales
 *   2. Affichage du compteur de messages dans le header
 *   3. Affichage des messages du chat (user + assistant)
 *   4. Affichage du spinner de chargement quand isLoading === true
 *   5. Affichage des ProposalCards pending
 *   6. Affichage de la section "Profil construit" pour les cartes acceptées
 *   7. Affichage du bandeau "Tout est à jour" quand showAllDone === true
 *   8. Affichage des topic chips quand il n'y a aucune carte
 *   9. Rendu du bouton de reset et de la demande de confirmation
 *  10. Support du mode anglais (lang="en")
 */

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import ProfileAIAssistant from "../ProfileAIAssistant";
import type { Message, ProposalCard } from "../proposal/types";
import type { UseProfileChatReturn } from "../useProfileChat";

// ─── Mock de useProfileChat ───────────────────────────────────────────────────

// On mappe le module entier pour contrôler ce que le hook retourne
jest.mock("../useProfileChat", () => ({
  useProfileChat: jest.fn(),
}));

// On importe le mock après jest.mock() pour pouvoir l'appeler
import { useProfileChat } from "../useProfileChat";
const mockUseProfileChat = useProfileChat as jest.MockedFunction<typeof useProfileChat>;

// ─── Mock de fetch global ─────────────────────────────────────────────────────

global.fetch = jest.fn(() =>
  Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
) as jest.Mock;

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function makeMockCard(overrides: Partial<ProposalCard> = {}): ProposalCard {
  return {
    id: `card-${Math.random()}`,
    type: "location",
    title: "Lausanne",
    description: "Lieu cible",
    raw: { data: { name: "Lausanne" } },
    status: "pending",
    emoji: "📍",
    ...overrides,
  };
}

function makeMockMessage(overrides: Partial<Message> = {}): Message {
  return {
    role: "assistant",
    content: "Bonjour ! Raconte-moi ton parcours.",
    ...overrides,
  };
}

/** Retourne un objet UseProfileChatReturn complet avec les handlers mockés */
function makeHookReturn(overrides: Partial<UseProfileChatReturn> = {}): UseProfileChatReturn {
  return {
    messages: [],
    input: "",
    setInput: jest.fn(),
    isLoading: false,
    proposals: [],
    showResetConfirm: false,
    setShowResetConfirm: jest.fn(),
    showAllDone: false,
    scrollRef: { current: null },
    panelRef: { current: null },
    messagesEndRef: { current: null },
    pending: [],
    acceptedCards: [],
    rejectedCards: [],
    chatMessages: [],
    handleAccept: jest.fn(),
    handleReject: jest.fn(),
    handleRestore: jest.fn(),
    handleAcceptAll: jest.fn(),
    handleSend: jest.fn(),
    handleQuickReply: jest.fn(),
    handleRetry: jest.fn(),
    handleReset: jest.fn(),
    ...overrides,
  };
}

// ─── Helper de rendu ─────────────────────────────────────────────────────────

function renderComponent(hookOverrides: Partial<UseProfileChatReturn> = {}, lang: "fr" | "en" = "fr") {
  mockUseProfileChat.mockReturnValue(makeHookReturn(hookOverrides));
  return render(<ProfileAIAssistant lang={lang} />);
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("ProfileAIAssistant", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── 1. Rendu sans crash ──────────────────────────────────────────────────────
  it("se rend sans erreur avec les props minimales", () => {
    renderComponent();
    // La présence de l'input de chat confirme le montage du composant
    expect(screen.getByPlaceholderText("Raconte-moi ton parcours...")).toBeInTheDocument();
  });

  // ── 2. Compteur de messages ──────────────────────────────────────────────────
  it("affiche le compteur de messages dans le header du chat", () => {
    const chatMessages = [
      makeMockMessage({ role: "assistant", content: "Bonjour !" }),
      makeMockMessage({ role: "user", content: "Salut !" }),
    ];
    renderComponent({ chatMessages });
    // Le header affiche "N messages"
    expect(screen.getByText("2 messages")).toBeInTheDocument();
  });

  // ── 3. Messages du chat ──────────────────────────────────────────────────────
  it("rend chaque message du chat avec son contenu", () => {
    const chatMessages = [
      makeMockMessage({ role: "assistant", content: "Bonjour ! Raconte-moi ton parcours." }),
      makeMockMessage({ role: "user", content: "J'ai travaillé chez ACME." }),
    ];
    renderComponent({ chatMessages });
    expect(screen.getByText("Bonjour ! Raconte-moi ton parcours.")).toBeInTheDocument();
    expect(screen.getByText("J'ai travaillé chez ACME.")).toBeInTheDocument();
  });

  // ── 4. Spinner de chargement ─────────────────────────────────────────────────
  it("affiche les indicateurs de chargement quand isLoading === true", () => {
    renderComponent({ isLoading: true });
    // Les 3 points de chargement animés sont rendus via des <span> avec animate-bounce
    const bouncingDots = document.querySelectorAll(".animate-bounce");
    expect(bouncingDots.length).toBe(3);
  });

  it("désactive le bouton Send quand isLoading === true", () => {
    renderComponent({ isLoading: true, input: "test" });
    // Le bouton Send est ciblé via son data-testid="send-button" (ajouté dans ProfileAIAssistant.tsx).
    // isLoading=true rend le bouton disabled quel que soit input.
    const sendButton = screen.getByTestId("send-button");
    expect(sendButton).toBeDisabled();
  });

  // ── 5. ProposalCards pending ─────────────────────────────────────────────────
  it("affiche la section 'Nouvelles suggestions' quand il y a des cartes pending", () => {
    const pending = [
      makeMockCard({ id: "loc-1", title: "Lausanne", type: "location" }),
      makeMockCard({ id: "loc-2", title: "Genève", type: "location", raw: { data: { name: "Genève" } } }),
    ];
    renderComponent({ pending });
    expect(screen.getByText("Nouvelles suggestions")).toBeInTheDocument();
    expect(screen.getByText("Lausanne")).toBeInTheDocument();
    expect(screen.getByText("Genève")).toBeInTheDocument();
  });

  it("affiche le badge de compteur du nombre de suggestions pending", () => {
    const pending = [
      makeMockCard({ id: "p-1" }),
      makeMockCard({ id: "p-2", title: "Genève", raw: { data: { name: "Genève" } } }),
    ];
    renderComponent({ pending });
    // Le badge "2" est dans le header des suggestions
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("appelle handleAcceptAll au clic sur 'Tout valider'", () => {
    const handleAcceptAll = jest.fn();
    const pending = [makeMockCard()];
    renderComponent({ pending, handleAcceptAll });
    fireEvent.click(screen.getByText(/Tout valider/i));
    expect(handleAcceptAll).toHaveBeenCalledTimes(1);
  });

  // ── 6. Section "Profil construit" ────────────────────────────────────────────
  it("affiche la section 'Profil construit' quand il y a des cartes acceptées", () => {
    const acceptedCards = [
      makeMockCard({ status: "accepted", title: "Lausanne" }),
    ];
    renderComponent({ acceptedCards });
    expect(screen.getByText("Profil construit")).toBeInTheDocument();
  });

  it("affiche la location Lausanne dans la liste du profil construit", () => {
    const acceptedCards = [
      makeMockCard({ status: "accepted", title: "Lausanne" }),
    ];
    renderComponent({ acceptedCards });
    // Le label affiché est d.name || d.language || d.role || … || card.title
    expect(screen.getAllByText("Lausanne").length).toBeGreaterThanOrEqual(1);
  });

  // ── 7. Bandeau "Tout est à jour" ─────────────────────────────────────────────
  it("affiche le bandeau de succès quand showAllDone=true et pending=[]", () => {
    renderComponent({ showAllDone: true, pending: [] });
    // Le texte exact dépend de l'encodage du fichier source.
    // On cherche la partie ASCII invariante pour être robuste.
    expect(screen.getByText(/tout est/i)).toBeInTheDocument();
  });

  // ── 8. Topic chips (état vide) ───────────────────────────────────────────────
  it("affiche les topic chips quand il n'y a aucune carte", () => {
    renderComponent({
      pending: [],
      acceptedCards: [],
      rejectedCards: [],
      showAllDone: false,
    });
    // La question "De quoi on parle maintenant ?" apparaît dans l'état vide
    expect(screen.getByText("De quoi on parle maintenant ?")).toBeInTheDocument();
  });

  it("n'affiche PAS les topic chips quand il y a des cartes pending", () => {
    renderComponent({
      pending: [makeMockCard()],
      acceptedCards: [],
      rejectedCards: [],
    });
    expect(screen.queryByText("De quoi on parle maintenant ?")).not.toBeInTheDocument();
  });

  // ── 9. Bouton de reset ───────────────────────────────────────────────────────
  it("affiche la demande de confirmation quand showResetConfirm=true", () => {
    renderComponent({ showResetConfirm: true });
    expect(screen.getByText(/Effacer l'historique ?/i)).toBeInTheDocument();
    expect(screen.getByText("Oui")).toBeInTheDocument();
    expect(screen.getByText("Non")).toBeInTheDocument();
  });

  it("appelle handleReset au clic sur 'Oui' dans la confirmation de reset", () => {
    const handleReset = jest.fn();
    renderComponent({ showResetConfirm: true, handleReset });
    fireEvent.click(screen.getByText("Oui"));
    expect(handleReset).toHaveBeenCalledTimes(1);
  });

  it("appelle setShowResetConfirm(false) au clic sur 'Non'", () => {
    const setShowResetConfirm = jest.fn();
    renderComponent({ showResetConfirm: true, setShowResetConfirm });
    fireEvent.click(screen.getByText("Non"));
    expect(setShowResetConfirm).toHaveBeenCalledWith(false);
  });

  // ── 10. Mode anglais ─────────────────────────────────────────────────────────
  it("affiche le placeholder anglais de l'input quand lang='en'", () => {
    renderComponent({}, "en");
    expect(screen.getByPlaceholderText("Tell me about your journey...")).toBeInTheDocument();
  });

  it("affiche 'New Suggestions' en anglais quand il y a des pending", () => {
    renderComponent({ pending: [makeMockCard()] }, "en");
    expect(screen.getByText("New Suggestions")).toBeInTheDocument();
  });

  it("affiche 'What shall we talk about?' en anglais dans l'état vide", () => {
    renderComponent(
      { pending: [], acceptedCards: [], rejectedCards: [], showAllDone: false },
      "en"
    );
    expect(screen.getByText("What shall we talk about?")).toBeInTheDocument();
  });
});
