"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Send, Wand2, Bot, User, Sparkles, Check, Trash2, Target,
  Wrench, Languages, Briefcase, GraduationCap, FolderKanban, X,
  CheckCircle, ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ===== Types =====

interface Message {
  role: "user" | "assistant";
  content: string;
  quickReplies?: string[];
  diggingHint?: string;
}

type ProposalType = "skill" | "language" | "experience" | "education" | "project";

interface ProposalCard {
  id: string;
  type: ProposalType;
  title: string;
  description: string;
  category?: string;
  raw: any; // raw data from backend
  status: "pending" | "accepted" | "rejected" | "animating-out";
}

// ===== Helpers =====

const TYPE_CONFIG: Record<ProposalType, { icon: any; label: string; labelFr: string; color: string; bg: string }> = {
  skill:      { icon: Wrench,         label: "Skill",      labelFr: "Compétence",  color: "text-amber-400",   bg: "bg-amber-500/10" },
  language:   { icon: Languages,      label: "Language",    labelFr: "Langue",      color: "text-blue-400",    bg: "bg-blue-500/10" },
  experience: { icon: Briefcase,      label: "Experience",  labelFr: "Expérience",  color: "text-purple-400",  bg: "bg-purple-500/10" },
  education:  { icon: GraduationCap,  label: "Education",   labelFr: "Formation",   color: "text-emerald-400", bg: "bg-emerald-500/10" },
  project:    { icon: FolderKanban,   label: "Project",     labelFr: "Projet",      color: "text-pink-400",    bg: "bg-pink-500/10" },
};

function detectDiggingHint(text: string, lang: "fr" | "en"): string | undefined {
  const lc = text.toLowerCase();
  if (!text.includes("?")) return undefined;
  const hints = lang === "fr"
    ? [
        { kw: ["combien", "nombre", "quantité"], h: "🎯 L'IA cherche à quantifier votre expérience" },
        { kw: ["précise", "détail", "exemple", "concret"], h: "🔍 L'IA veut un exemple concret" },
        { kw: ["pourquoi", "motivation", "raison"], h: "💡 L'IA explore vos motivations" },
        { kw: ["résultat", "impact", "amélioration"], h: "📊 L'IA mesure vos résultats" },
        { kw: ["équipe", "collabor", "manager"], h: "👥 L'IA explore votre travail d'équipe" },
        { kw: ["outil", "logiciel", "technolog"], h: "🛠️ L'IA identifie vos outils" },
        { kw: ["durée", "année", "mois", "temps"], h: "⏱️ L'IA évalue la durée" },
      ]
    : [
        { kw: ["how many", "amount", "quantity"], h: "🎯 The AI is quantifying your experience" },
        { kw: ["specific", "detail", "example"], h: "🔍 The AI wants a concrete example" },
        { kw: ["why", "motivation"], h: "💡 Exploring your motivations" },
        { kw: ["result", "impact"], h: "📊 Measuring your results" },
        { kw: ["team", "collaborat"], h: "👥 Exploring teamwork" },
        { kw: ["tool", "software", "technolog"], h: "🛠️ Identifying your tools" },
        { kw: ["duration", "year", "month"], h: "⏱️ Assessing experience duration" },
      ];
  for (const d of hints) {
    if (d.kw.some((k) => lc.includes(k))) return d.h;
  }
  return undefined;
}

function detectQuickReplies(text: string, lang: "fr" | "en"): string[] | undefined {
  const lc = text.toLowerCase();
  if (!text.includes("?")) return undefined;
  const patterns = lang === "fr"
    ? ["est-ce que", "as-tu", "avais-tu", "utilises-tu", "maîtrises-tu", "connais-tu", "c'est correct"]
    : ["do you", "did you", "have you", "are you", "is that correct", "would you say"];
  if (patterns.some((p) => lc.includes(p))) {
    return lang === "fr"
      ? ["👍 Oui, exactement", "👎 Non, pas vraiment", "🔄 Plus ou moins"]
      : ["👍 Yes, exactly", "👎 No, not really", "🔄 More or less"];
  }
  return undefined;
}

function playSuccessSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch {}
}

/** Guess proposal type from backend data */
function inferProposalType(skill: any): ProposalType {
  if (skill.type) return skill.type;
  const name = (skill.name || skill.category || "").toLowerCase();
  if (["langue", "language", "anglais", "français", "espagnol", "allemand", "portugais", "serbe", "italian", "french", "english", "spanish", "german"].some(k => name.includes(k))) return "language";
  if (["expérience", "experience", "emploi", "poste", "job"].some(k => name.includes(k))) return "experience";
  if (["formation", "education", "diplôme", "master", "licence", "bachelor", "bts", "bac"].some(k => name.includes(k))) return "education";
  if (["projet", "project", "app", "application"].some(k => name.includes(k))) return "project";
  return "skill";
}

// ===== Proposal Card Component =====

function ProposalCardUI({
  card,
  onAccept,
  onReject,
  lang,
}: {
  card: ProposalCard;
  onAccept: () => void;
  onReject: () => void;
  lang: "fr" | "en";
}) {
  const config = TYPE_CONFIG[card.type];
  const IconComponent = config.icon;

  return (
    <div
      className={cn(
        "relative border-l-2 rounded-lg p-3 transition-all duration-300",
        card.status === "pending" && "animate-slide-in-right animate-golden-pulse",
        card.status === "accepted" && "border-l-emerald-400 bg-emerald-500/10 opacity-60",
        card.status === "rejected" && "animate-fade-out-up opacity-0",
        card.status === "pending" && "border-l-amber-400 bg-white/5 hover:bg-white/8",
      )}
    >
      {/* Type badge + Title */}
      <div className="flex items-start gap-2">
        <div className={cn("p-1.5 rounded-md flex-shrink-0", config.bg)}>
          <IconComponent className={cn("w-3.5 h-3.5", config.color)} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white truncate">{card.title}</span>
            {card.status === "accepted" && (
              <CheckCircle className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            )}
          </div>
          <span className={cn("text-[10px] uppercase tracking-wider", config.color)}>
            {lang === "fr" ? config.labelFr : config.label}
          </span>
        </div>
      </div>

      {/* Description / Magic text */}
      {card.description && (
        <p className="text-xs text-white/50 italic mt-2 leading-relaxed line-clamp-3 pl-8">
          &ldquo;{card.description}&rdquo;
        </p>
      )}

      {/* Actions */}
      {card.status === "pending" && (
        <div className="flex gap-1.5 mt-2.5 pl-8">
          <button
            onClick={onAccept}
            className="text-[11px] flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 transition-colors font-medium"
          >
            <Check className="w-3 h-3" />
            {lang === "fr" ? "Valider" : "Accept"}
          </button>
          <button
            onClick={onReject}
            className="text-[11px] flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/5 text-white/40 hover:bg-red-500/15 hover:text-red-300 transition-colors"
          >
            <X className="w-3 h-3" />
            {lang === "fr" ? "Rejeter" : "Reject"}
          </button>
        </div>
      )}

      {card.status === "accepted" && (
        <p className="text-[11px] text-emerald-400/60 mt-2 pl-8">
          {lang === "fr" ? "✨ Ajouté au profil" : "✨ Added to profile"}
        </p>
      )}
    </div>
  );
}

// ===== Main Page =====

export default function AIAssistantPage() {
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [proposals, setProposals] = useState<ProposalCard[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Language support
  useEffect(() => {
    const savedLang = localStorage.getItem("app-language");
    if (savedLang === "en" || savedLang === "fr") setLang(savedLang);
    const handler = (e: CustomEvent<"fr" | "en">) => setLang(e.detail);
    window.addEventListener("language-change", handler as EventListener);
    return () => window.removeEventListener("language-change", handler as EventListener);
  }, []);

  // Set initial message when lang is ready
  useEffect(() => {
    setMessages([{
      role: "assistant",
      content: lang === "fr"
        ? "Bonjour ! Je suis ton Assistant IA. Raconte-moi ton parcours, tes expériences, tes compétences — et je construis ton CV en temps réel. Par quoi veux-tu commencer ?"
        : "Hello! I'm your AI Assistant. Tell me about your background, experiences, skills — and I'll build your CV in real time. Where shall we start?",
    }]);
  }, [lang]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = panelRef.current.scrollHeight;
  }, [proposals]);

  // Clean up "animating-out" cards
  useEffect(() => {
    const animating = proposals.filter(p => p.status === "animating-out");
    if (animating.length === 0) return;
    const timer = setTimeout(() => {
      setProposals(prev => prev.filter(p => p.status !== "animating-out"));
    }, 400);
    return () => clearTimeout(timer);
  }, [proposals]);

  // === Accept a proposal → PUT to profile ===
  const handleAccept = useCallback(async (cardId: string) => {
    const card = proposals.find(p => p.id === cardId);
    if (!card) return;

    // Mark as accepted immediately for UX
    setProposals(prev => prev.map(p => p.id === cardId ? { ...p, status: "accepted" as const } : p));
    playSuccessSound();

    // Notify chat
    setMessages(prev => [...prev, {
      role: "assistant",
      content: lang === "fr"
        ? `✅ **${card.title}** a été ajouté à votre profil !`
        : `✅ **${card.title}** has been added to your profile!`,
    }]);

    // Persist to backend
    try {
      // First get current profile
      const getRes = await fetch("http://localhost:8000/profile");
      if (!getRes.ok) throw new Error("Failed to fetch profile");
      const currentProfile = await getRes.json();

      // Merge the new data based on type
      const updatedProfile = { ...currentProfile };

      if (card.type === "skill") {
        const existing = updatedProfile.skills || [];
        const categoryName = card.category || "Compétences Détectées";
        const catIdx = existing.findIndex((s: any) => (s.category || "").toLowerCase() === categoryName.toLowerCase());
        if (catIdx >= 0) {
          existing[catIdx].items = [...(existing[catIdx].items || []), card.title];
        } else {
          existing.push({ category: categoryName, items: [card.title] });
        }
        updatedProfile.skills = existing;
      } else if (card.type === "language") {
        const existing = updatedProfile.languages || [];
        existing.push({ name: card.title, level: card.description || "Intermédiaire" });
        updatedProfile.languages = existing;
      } else if (card.type === "experience") {
        const existing = updatedProfile.experiences || [];
        existing.push({ title: card.title, company: "", description: card.description || "" });
        updatedProfile.experiences = existing;
      } else if (card.type === "education") {
        const existing = updatedProfile.education || [];
        existing.push({ degree: card.title, institution: "", description: card.description || "" });
        updatedProfile.education = existing;
      } else if (card.type === "project") {
        const existing = updatedProfile.projects || [];
        existing.push({ name: card.title, description: card.description || "" });
        updatedProfile.projects = existing;
      }

      await fetch("http://localhost:8000/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedProfile),
      });
    } catch {
      // non-blocking persist
    }
  }, [proposals, lang]);

  // === Reject a proposal ===
  const handleReject = useCallback((cardId: string) => {
    setProposals(prev => prev.map(p => p.id === cardId ? { ...p, status: "animating-out" as const } : p));
  }, []);

  // === Accept all pending ===
  const handleAcceptAll = useCallback(() => {
    const pending = proposals.filter(p => p.status === "pending");
    pending.forEach(p => handleAccept(p.id));
  }, [proposals, handleAccept]);

  // === Quick reply ===
  const handleQuickReply = (reply: string) => {
    setMessages(prev => [...prev, { role: "user", content: reply }]);
    sendMessage(reply);
  };

  // === Send message ===
  const sendMessage = async (text: string) => {
    setIsLoading(true);
    try {
      const response = await fetch("http://localhost:8000/profile/interview/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: messages }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ detail: "Unknown error" }));
        throw new Error(err.detail || "Failed");
      }

      const data = await response.json();
      const aiMessage = data.response || data.message || "";

      if (aiMessage) {
        setMessages(prev => [...prev, {
          role: "assistant",
          content: aiMessage,
          diggingHint: detectDiggingHint(aiMessage, lang),
          quickReplies: detectQuickReplies(aiMessage, lang),
        }]);
      }

      // Process new skills → proposal cards
      if (data.new_skills?.length > 0) {
        const newProposals: ProposalCard[] = [];
        if (typeof data.new_skills[0] === "string") {
          for (const name of data.new_skills) {
            const type = inferProposalType({ name });
            newProposals.push({
              id: Math.random().toString(36).substr(2, 9),
              type,
              title: name,
              description: "",
              category: type === "skill" ? "Détecté" : undefined,
              raw: { name },
              status: "pending",
            });
          }
        } else {
          for (const s of data.new_skills) {
            const type = inferProposalType(s);
            newProposals.push({
              id: Math.random().toString(36).substr(2, 9),
              type,
              title: s.name || s.category || "Compétence",
              description: s.description || (s.items ? s.items.join(", ") : ""),
              category: s.category,
              raw: s,
              status: "pending",
            });
          }
        }
        if (newProposals.length > 0) {
          setProposals(prev => [...prev, ...newProposals]);
          playSuccessSound();
        }
      }
    } catch (error: any) {
      let msg = lang === "fr"
        ? "Désolé, problème de connexion. Peux-tu répéter ?"
        : "Sorry, connection issue. Can you repeat?";
      if (error.message?.includes("Service not initialized") || error.message?.includes("API key")) {
        msg = lang === "fr"
          ? "⚠️ Le service IA n'est pas initialisé. Configurez la clé API dans les paramètres (sidebar)."
          : "⚠️ AI service not initialized. Configure the API key in settings (sidebar).";
      }
      setMessages(prev => [...prev, { role: "assistant", content: msg }]);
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

  const pendingCount = proposals.filter(p => p.status === "pending").length;
  const acceptedCount = proposals.filter(p => p.status === "accepted").length;

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-slate-900 via-purple-900/20 to-slate-900">
      {/* ===== Header ===== */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-black/20 backdrop-blur-sm flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-purple-500/20">
            <Wand2 className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">
              {lang === "fr" ? "Assistant IA" : "AI Assistant"}
            </h1>
            <p className="text-xs text-white/40">
              {lang === "fr"
                ? "Raconte ton parcours. Je construis ton CV."
                : "Tell your story. I build your CV."}
            </p>
          </div>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-4">
          {proposals.length > 0 && (
            <div className="flex items-center gap-3 text-xs">
              <span className="text-amber-300">
                {pendingCount} {lang === "fr" ? "en attente" : "pending"}
              </span>
              <span className="text-emerald-400">
                {acceptedCount} {lang === "fr" ? "validées" : "accepted"}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* ===== Split Body ===== */}
      <div className="flex-1 flex min-h-0">
        {/* ===== Left: Chat ===== */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3" ref={scrollRef}>
            {messages.map((msg, idx) => (
              <div key={idx}>
                {/* Digging hint */}
                {msg.diggingHint && (
                  <div className="flex items-center gap-1.5 mb-1.5 ml-10 animate-in fade-in slide-in-from-left-3 duration-300">
                    <Target className="w-3 h-3 text-blue-400" />
                    <span className="text-[11px] text-blue-400/80 italic">{msg.diggingHint}</span>
                  </div>
                )}

                <div
                  className={cn(
                    "flex gap-2.5 max-w-[85%]",
                    msg.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto"
                  )}
                >
                  <div
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                      msg.role === "user"
                        ? "bg-purple-600"
                        : "bg-gradient-to-br from-blue-600 to-purple-600"
                    )}
                  >
                    {msg.role === "user" ? (
                      <User className="w-4 h-4 text-white" />
                    ) : (
                      <Bot className="w-4 h-4 text-white" />
                    )}
                  </div>
                  <div>
                    <div
                      className={cn(
                        "p-3 rounded-2xl text-sm leading-relaxed",
                        msg.role === "user"
                          ? "bg-purple-600 text-white rounded-tr-none"
                          : "bg-white/10 text-white/90 rounded-tl-none"
                      )}
                    >
                      {msg.content}
                    </div>

                    {/* Quick replies */}
                    {msg.quickReplies && msg.role === "assistant" && idx === messages.length - 1 && !isLoading && (
                      <div className="flex flex-wrap gap-1.5 mt-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        {msg.quickReplies.map((reply, rIdx) => (
                          <button
                            key={rIdx}
                            onClick={() => handleQuickReply(reply)}
                            className="text-xs px-3 py-1.5 rounded-full border border-white/15 text-white/70 hover:bg-purple-500/20 hover:text-purple-300 hover:border-purple-400/30 transition-all"
                          >
                            {reply}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-2.5 mr-auto max-w-[85%]">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-white" />
                </div>
                <div className="bg-white/10 p-3 rounded-2xl rounded-tl-none flex gap-1 items-center">
                  <span className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="p-4 border-t border-white/10 flex-shrink-0 bg-black/10">
            <div className="flex gap-2 max-w-3xl mx-auto">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder={lang === "fr" ? "Raconte-moi ton parcours..." : "Tell me about your journey..."}
                className="flex-1 bg-white/5 border border-white/10 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/30 outline-none transition-all"
              />
              <button
                onClick={handleSend}
                disabled={isLoading || !input.trim()}
                className="px-4 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ===== Right: Staging Area ===== */}
        <div className="w-[340px] lg:w-[380px] flex flex-col min-h-0 border-l border-white/10 bg-black/20 max-md:hidden">
          {/* Panel header */}
          <div className="p-4 border-b border-white/5 flex-shrink-0">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                {lang === "fr" ? "Zone de Validation" : "Staging Area"}
              </h2>
              {acceptedCount > 0 && (
                <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                  {acceptedCount} ✓
                </span>
              )}
            </div>

            {pendingCount > 0 && (
              <button
                onClick={handleAcceptAll}
                className="mt-3 w-full text-xs py-2 rounded-lg bg-gradient-to-r from-emerald-600/20 to-emerald-500/10 text-emerald-300 hover:from-emerald-600/30 hover:to-emerald-500/20 transition-all flex items-center justify-center gap-1.5 font-medium border border-emerald-500/20"
              >
                <Check className="w-3 h-3" />
                {lang === "fr"
                  ? `Tout valider (${pendingCount})`
                  : `Accept all (${pendingCount})`}
              </button>
            )}
          </div>

          {/* Cards */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2" ref={panelRef}>
            {proposals.filter(p => p.status !== "animating-out").length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center px-6">
                <div className="w-14 h-14 rounded-full bg-white/5 flex items-center justify-center mb-4">
                  <Sparkles className="w-6 h-6 text-white/10" />
                </div>
                <p className="text-sm text-white/30 leading-relaxed">
                  {lang === "fr"
                    ? "Raconte ton parcours dans le chat. Les propositions de l'IA apparaîtront ici pour validation."
                    : "Share your journey in the chat. AI proposals will appear here for review."}
                </p>
                <div className="mt-4 flex flex-wrap gap-2 justify-center">
                  {Object.entries(TYPE_CONFIG).map(([key, cfg]) => {
                    const Icon = cfg.icon;
                    return (
                      <span key={key} className={cn("text-[10px] flex items-center gap-1 px-2 py-1 rounded-full", cfg.bg, cfg.color)}>
                        <Icon className="w-3 h-3" />
                        {lang === "fr" ? cfg.labelFr : cfg.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            ) : (
              proposals
                .filter(p => p.status !== "animating-out")
                .map((card) => (
                  <ProposalCardUI
                    key={card.id}
                    card={card}
                    onAccept={() => handleAccept(card.id)}
                    onReject={() => handleReject(card.id)}
                    lang={lang}
                  />
                ))
            )}
          </div>

          {/* Progress footer */}
          {proposals.length > 0 && (
            <div className="p-3 border-t border-white/5 flex-shrink-0">
              <div className="flex items-center justify-between text-[10px] text-white/30 mb-1.5">
                <span>{proposals.length} {lang === "fr" ? "propositions" : "proposals"}</span>
                <span>{acceptedCount} {lang === "fr" ? "au profil" : "in profile"}</span>
              </div>
              <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 rounded-full transition-all duration-700"
                  style={{ width: `${proposals.length > 0 ? (acceptedCount / proposals.length) * 100 : 0}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
