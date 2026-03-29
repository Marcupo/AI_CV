import { useState, useRef, useEffect, useCallback, RefObject } from "react";
import {
  Message,
  ProposalCard,
  ProposalType,
  playSuccessSound,
  sanitizeLanguageLevel,
  normalizeType,
  inferProposalType,
  detectQuickReplies,
} from "./proposal/types";

// ─── Merge helpers ────────────────────────────────────────────────────────────

const BLOCKED_TITLES = [
  "nouvelle compétence", "new skill", "suggestion",
  "nouvelle langue", "new language",
  "nouvelle expérience", "new experience",
  "nouvelle formation", "new education",
  "nouveau projet", "new project",
  "nouveau loisir", "new hobby",
];

export function mergeCardIntoProfile(card: ProposalCard, updated: any) {
  const d = card.raw?.data || card.raw || {};
  const rawName = (d.name || card.title || "").toLowerCase().trim();
  if (BLOCKED_TITLES.some(b => rawName === b || rawName.includes(b))) return;

  if (card.type === "skill") {
    if (!updated.skills) updated.skills = [];
    const name = d.name || card.title;
    const cat = d.category || card.category || "Compétences Détectées";
    const idx = updated.skills.findIndex((s: any) => (s.category || "").toLowerCase() === cat.toLowerCase());
    if (idx >= 0) {
      const existing = new Set((updated.skills[idx].items || []).map((i: string) => i.toLowerCase()));
      if (!existing.has(name.toLowerCase())) {
        updated.skills[idx].items = [...(updated.skills[idx].items || []), name];
      }
    } else {
      updated.skills.push({ category: cat, items: [name] });
    }
  } else if (card.type === "language") {
    if (!updated.languages) updated.languages = [];
    const langName = d.name || d.language || card.title;
    const level = sanitizeLanguageLevel(d.level || d.proficiency || "Intermédiaire");
    const existIdx = updated.languages.findIndex((l: any) => (l.language || l.name || "").toLowerCase() === langName.toLowerCase());
    if (existIdx >= 0) {
      updated.languages[existIdx] = { language: langName, level };
    } else {
      updated.languages.push({ language: langName, level });
    }
  } else if (card.type === "experience") {
    if (!updated.experiences) updated.experiences = [];
    const position = d.role || d.position || d.title || card.title;
    const company = d.company || "";
    const exists = updated.experiences.some((e: any) =>
      (e.position || e.role || e.title || "").toLowerCase() === position.toLowerCase() &&
      (e.company || "").toLowerCase() === company.toLowerCase()
    );
    if (!exists) {
      updated.experiences.push({
        company,
        position,
        start_date: d.start_date || null,
        end_date: d.end_date || null,
        description: d.description || "",
        tech_stack: d.tech_stack || [],
      });
    }
  } else if (card.type === "education") {
    if (!updated.education) updated.education = [];
    const degree = d.degree || d.diploma || card.title;
    const school = d.school || d.institution || "";
    const exists = updated.education.some((e: any) => (e.degree || "").toLowerCase() === degree.toLowerCase());
    if (!exists) {
      updated.education.push({
        school,
        degree,
        start_date: d.start_date || d.year || null,
        end_date: d.end_date || null,
        description: d.description || null,
      });
    }
  } else if (card.type === "project") {
    if (!updated.projects) updated.projects = [];
    const name = d.name || card.title;
    const exists = updated.projects.some((p: any) => (p.name || "").toLowerCase() === name.toLowerCase());
    if (!exists) {
      updated.projects.push({
        name,
        description: d.description || null,
        technologies: d.technologies || [],
        url: d.url || null,
      });
    }
  } else if (card.type === "hobby") {
    if (!updated.hobbies) updated.hobbies = [];
    const name = d.name || card.title;
    const exists = updated.hobbies.some((h: any) => (h.name || "").toLowerCase() === name.toLowerCase());
    if (!exists) {
      updated.hobbies.push({ name, description: d.description || null });
    }
  } else if (card.type === "location") {
    if (!updated.career_compass) updated.career_compass = {};
    if (!updated.career_compass.targetLocations) updated.career_compass.targetLocations = [];
    const name = d.name || card.title;
    const exists = updated.career_compass.targetLocations.some(
      (c: string) => c.toLowerCase() === name.toLowerCase()
    );
    if (!exists) {
      updated.career_compass.targetLocations.push(name);
    }
  }
}

export function removeCardFromProfile(card: ProposalCard, updated: any) {
  const d = card.raw?.data || card.raw || {};

  if (card.type === "skill") {
    const name = (d.name || card.title || "").toLowerCase();
    if (updated.skills) {
      for (let i = 0; i < updated.skills.length; i++) {
        updated.skills[i].items = (updated.skills[i].items || []).filter(
          (item: string) => item.toLowerCase() !== name
        );
      }
      // Remove empty categories
      updated.skills = updated.skills.filter((s: any) => s.items && s.items.length > 0);
    }
  } else if (card.type === "language") {
    const langName = (d.name || d.language || card.title || "").toLowerCase();
    if (updated.languages) {
      updated.languages = updated.languages.filter(
        (l: any) => (l.language || l.name || "").toLowerCase() !== langName
      );
    }
  } else if (card.type === "experience") {
    const position = (d.role || d.position || d.title || card.title || "").toLowerCase();
    const company = (d.company || "").toLowerCase();
    if (updated.experiences) {
      updated.experiences = updated.experiences.filter(
        (e: any) => !(
          (e.position || e.role || e.title || "").toLowerCase() === position &&
          (e.company || "").toLowerCase() === company
        )
      );
    }
  } else if (card.type === "education") {
    const degree = (d.degree || d.diploma || card.title || "").toLowerCase();
    if (updated.education) {
      updated.education = updated.education.filter(
        (e: any) => (e.degree || "").toLowerCase() !== degree
      );
    }
  } else if (card.type === "project") {
    const name = (d.name || card.title || "").toLowerCase();
    if (updated.projects) {
      updated.projects = updated.projects.filter(
        (p: any) => (p.name || "").toLowerCase() !== name
      );
    }
  } else if (card.type === "hobby") {
    const name = (d.name || card.title || "").toLowerCase();
    if (updated.hobbies) {
      updated.hobbies = updated.hobbies.filter(
        (h: any) => (h.name || "").toLowerCase() !== name
      );
    }
  } else if (card.type === "location") {
    const name = (d.name || card.title || "").toLowerCase();
    if (updated.career_compass?.targetLocations) {
      updated.career_compass.targetLocations = updated.career_compass.targetLocations.filter(
        (c: string) => c.toLowerCase() !== name
      );
    }
  }
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UseProfileChatReturn {
  messages: Message[];
  input: string;
  setInput: (v: string) => void;
  isLoading: boolean;
  proposals: ProposalCard[];
  showResetConfirm: boolean;
  setShowResetConfirm: (v: boolean) => void;
  showAllDone: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  pending: ProposalCard[];
  acceptedCards: ProposalCard[];
  rejectedCards: ProposalCard[];
  chatMessages: Message[];
  handleAccept: (cardId: string) => Promise<void>;
  handleReject: (id: string) => void;
  handleRestore: (id: string) => void;
  handleAcceptAll: () => Promise<void>;
  handleSend: () => void;
  handleQuickReply: (reply: string) => void;
  handleRetry: (failedText: string, errorMsgIdx: number) => void;
  handleReset: () => void;
}

export function useProfileChat(
  lang: "fr" | "en",
  onProfileUpdated?: () => void
): UseProfileChatReturn {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [proposals, setProposals] = useState<ProposalCard[]>([]);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [currentProfile, setCurrentProfile] = useState<any>(null);
  const [showAllDone, setShowAllDone] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages([{
      role: "assistant",
      content: lang === "fr"
        ? "Bonjour ! Raconte-moi ton parcours, tes expériences, tes compétences — je construis ton profil en temps réel. Par quoi on commence ?"
        : "Hello! Tell me about your journey, experiences, skills — I'll build your profile in real time. Where shall we start?",
    }]);
    fetch("http://localhost:8000/profile")
      .then(r => r.ok ? r.json() : null)
      .then(p => { if (p) setCurrentProfile(p); })
      .catch(() => {});
  }, [lang]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = panelRef.current.scrollHeight;
  }, [proposals]);

  useEffect(() => {
    const animating = proposals.filter(p => p.status === "animating-out");
    if (animating.length === 0) return;
    const timer = setTimeout(() => setProposals(prev => prev.filter(p => p.status !== "animating-out")), 400);
    return () => clearTimeout(timer);
  }, [proposals]);

  useEffect(() => {
    if (showAllDone) {
      const t = setTimeout(() => setShowAllDone(false), 2500);
      return () => clearTimeout(t);
    }
  }, [showAllDone]);

  useEffect(() => {
    if (proposals.some(p => p.justUpdated)) {
      const t = setTimeout(() => {
        setProposals(prev => prev.map(p => p.justUpdated ? { ...p, justUpdated: false } : p));
      }, 1500);
      return () => clearTimeout(t);
    }
  }, [proposals]);

  // ── Accept single ────────────────────────────────────────────────────────────
  const handleAccept = useCallback(async (cardId: string) => {
    const card = proposals.find(p => p.id === cardId);
    if (!card) return;
    const displayName = card.raw?.data?.name || card.raw?.data?.language || card.raw?.name || card.title;

    try {
      const getRes = await fetch("http://localhost:8000/profile");
      if (!getRes.ok) throw new Error("fetch failed");
      const profile = await getRes.json();
      const updated = structuredClone(profile);
      if (card.action === "delete") {
        removeCardFromProfile(card, updated);
      } else {
        mergeCardIntoProfile(card, updated);
      }

      const putRes = await fetch("http://localhost:8000/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
      if (!putRes.ok) throw new Error(`PUT failed: ${putRes.status}`);

      setProposals(prev => {
        const next = prev.map(p => p.id === cardId ? { ...p, status: "accepted" as const } : p);
        if (next.filter(p => p.status === "pending").length === 0) setShowAllDone(true);
        return next;
      });
      playSuccessSound();
      setCurrentProfile(updated);
      onProfileUpdated?.();
    } catch {
      setMessages(prev => [...prev, {
        role: "assistant",
        content: lang === "fr"
          ? `❌ Erreur lors de la sauvegarde de **${displayName}**. Réessaie.`
          : `❌ Failed to save **${displayName}**. Please retry.`,
        isError: true,
      }]);
    }
  }, [proposals, lang, onProfileUpdated]);

  // ── Reject / Restore ─────────────────────────────────────────────────────────
  const handleReject = useCallback((id: string) => {
    setProposals(prev => {
      const next = prev.map(p => p.id === id ? { ...p, status: "rejected" as const } : p);
      if (next.filter(p => p.status === "pending").length === 0 &&
          next.some(p => p.status === "accepted" || p.status === "rejected")) {
        setShowAllDone(true);
      }
      return next;
    });
  }, []);

  const handleRestore = useCallback((id: string) => {
    setProposals(prev => prev.map(p => p.id === id ? { ...p, status: "pending" as const } : p));
    setShowAllDone(false);
  }, []);

  // ── Accept ALL ───────────────────────────────────────────────────────────────
  const handleAcceptAll = useCallback(async () => {
    const pendingCards = proposals.filter(p => p.status === "pending");
    if (pendingCards.length === 0) return;

    try {
      const getRes = await fetch("http://localhost:8000/profile");
      if (!getRes.ok) throw new Error("fetch failed");
      const profile = await getRes.json();
      const updated = structuredClone(profile);
      for (const card of pendingCards) {
        if (card.action === "delete") {
          removeCardFromProfile(card, updated);
        } else {
          mergeCardIntoProfile(card, updated);
        }
      }

      const putRes = await fetch("http://localhost:8000/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
      if (!putRes.ok) throw new Error(`PUT failed: ${putRes.status}`);

      setProposals(prev => prev.map(p => p.status === "pending" ? { ...p, status: "accepted" as const } : p));
      setShowAllDone(true);
      playSuccessSound();
      setCurrentProfile(updated);
      onProfileUpdated?.();
    } catch {
      setMessages(prev => [...prev, {
        role: "assistant",
        content: lang === "fr"
          ? "❌ Erreur lors de la sauvegarde. Réessaie."
          : "❌ Failed to save proposals. Please retry.",
        isError: true,
      }]);
    }
  }, [proposals, lang, onProfileUpdated]);

  // ── Send message ─────────────────────────────────────────────────────────────
  const sendMessage = async (text: string) => {
    setIsLoading(true);
    try {
      const fullHistory = [...messages, { role: "user" as const, content: text }]
        .map(m => ({ role: m.role, content: m.content }));

      const res = await fetch("http://localhost:8000/profile/interview/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: fullHistory, current_profile: currentProfile }),
      });

      if (!res.ok) {
        const status = res.status;
        const errBody = await res.json().catch(() => ({ detail: `HTTP ${status}` }));
        const err = new Error(errBody.detail || `HTTP ${status}`) as any;
        err.status = status;
        throw err;
      }

      const data = await res.json();
      const aiMsg = data.response || data.message || "";

      if (aiMsg) {
        setMessages(prev => [...prev, {
          role: "assistant",
          content: aiMsg,
          quickReplies: detectQuickReplies(aiMsg, lang),
        }]);
      }

      const suggestions = data.suggested_changes || data.new_skills || [];
      if (suggestions.length > 0) {
        const FALLBACK_TITLES: Record<string, { fr: string; en: string }> = {
          skill:      { fr: "Nouvelle compétence", en: "New skill" },
          language:   { fr: "Nouvelle langue",     en: "New language" },
          experience: { fr: "Nouvelle expérience", en: "New experience" },
          education:  { fr: "Nouvelle formation",  en: "New education" },
          project:    { fr: "Nouveau projet",      en: "New project" },
          hobby:      { fr: "Nouveau loisir",      en: "New hobby" },
          location:   { fr: "Nouveau lieu",        en: "New location" },
        };

        const newP: ProposalCard[] = [];
        if (typeof suggestions[0] === "string") {
          for (const name of suggestions) {
            const type = inferProposalType({ name });
            newP.push({
              id: Math.random().toString(36).substr(2, 9),
              type, title: name, description: "",
              category: type === "skill" ? "Détecté" : undefined,
              raw: { name }, status: "pending",
            });
          }
        } else {
          for (const s of suggestions) {
            const type: ProposalType = s.type ? normalizeType(s.type) : inferProposalType(s);
            const d = s.data || s;
            const title = d.name || d.language || d.role || d.title || d.degree || d.diploma ||
              s.name || s.category || (FALLBACK_TITLES[type]?.[lang] ?? "Suggestion");
            const desc = d.description || (d.items ? d.items.join(", ") : "");
            newP.push({
              id: Math.random().toString(36).substr(2, 9),
              type, title, description: desc,
              category: d.category || s.category,
              raw: s, status: "pending",
              emoji: s.emoji || d.emoji || undefined,
              action: s.action || "upsert",
            });
          }
        }

        if (newP.length > 0) {
          setProposals(prev => {
            const updated = [...prev];
            const toAdd: ProposalCard[] = [];
            for (const card of newP) {
              const d = card.raw?.data || card.raw || {};
              const name = (d.name || d.language || d.role || d.degree || d.diploma || card.title || "").toLowerCase().trim();
              const dedupKey = `${card.type}-${name}`;
              const existingIdx = updated.findIndex(p => {
                if (p.status !== "pending") return false;
                const ed = p.raw?.data || p.raw || {};
                const eName = (ed.name || ed.language || ed.role || ed.degree || ed.diploma || p.title || "").toLowerCase().trim();
                return `${p.type}-${eName}` === dedupKey;
              });
              if (existingIdx !== -1) {
                updated[existingIdx] = { ...card, id: updated[existingIdx].id, justUpdated: true };
              } else {
                toAdd.push(card);
              }
            }
            return [...updated, ...toAdd];
          });
          playSuccessSound();
        }
      }
    } catch (error: any) {
      let msg: string;
      if (error.message?.includes("Service not initialized") || error.message?.includes("API key")) {
        msg = lang === "fr" ? "⚠️ Configurez la clé API dans les paramètres." : "⚠️ Configure the API key in settings.";
      } else if (error.message?.includes("500") || error.message?.includes("Internal")) {
        msg = lang === "fr"
          ? "Oups, l'IA a eu un petit hoquet technique (500). Peux-tu reformuler ou réessayer ?"
          : "Oops, the AI hit a technical hiccup (500). Try rephrasing or retry?";
      } else if (error.message?.includes("422") || error.message?.includes("Validation")) {
        msg = lang === "fr"
          ? "Le format du message n'est pas passé (422). Essaie de reformuler."
          : "Message format rejected (422). Try rephrasing.";
      } else if (error.message?.includes("Failed to fetch") || error.message?.includes("NetworkError")) {
        msg = lang === "fr"
          ? "Impossible de joindre le serveur. Vérifie ta connexion ou réessaie."
          : "Can't reach the server. Check your connection or retry.";
      } else {
        msg = lang === "fr"
          ? "Oups, l'IA a eu un petit hoquet technique. Peux-tu reformuler ou réessayer ?"
          : "Oops, the AI hit a technical hiccup. Try rephrasing or retry?";
      }
      setMessages(prev => [...prev, { role: "assistant", content: msg, isError: true, failedMessage: text }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = () => {
    if (!input.trim() || isLoading) return;
    const text = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: text }]);
    sendMessage(text);
  };

  const handleQuickReply = (reply: string) => {
    setMessages(prev => [...prev, { role: "user", content: reply }]);
    sendMessage(reply);
  };

  const handleRetry = (failedText: string, errorMsgIdx: number) => {
    setMessages(prev => prev.filter((_, i) => i !== errorMsgIdx));
    sendMessage(failedText);
  };

  const handleReset = () => {
    setMessages([{
      role: "assistant",
      content: lang === "fr"
        ? "🔄 Conversation réinitialisée. De quoi veux-tu parler ?"
        : "🔄 Conversation reset. What would you like to talk about?",
    }]);
    setProposals([]);
    setShowResetConfirm(false);
  };

  const pending = proposals.filter(p => p.status === "pending");
  const acceptedCards = proposals.filter(p => p.status === "accepted");
  const rejectedCards = proposals.filter(p => p.status === "rejected");
  const chatMessages = messages.filter(m => !m.isSystem);

  return {
    messages,
    input,
    setInput,
    isLoading,
    proposals,
    showResetConfirm,
    setShowResetConfirm,
    showAllDone,
    scrollRef,
    panelRef,
    messagesEndRef,
    pending,
    acceptedCards,
    rejectedCards,
    chatMessages,
    handleAccept,
    handleReject,
    handleRestore,
    handleAcceptAll,
    handleSend,
    handleQuickReply,
    handleRetry,
    handleReset,
  };
}
