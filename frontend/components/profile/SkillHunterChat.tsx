import { useState, useRef, useEffect, useCallback } from "react";
import { X, Send, Wand2, Bot, User, Sparkles, Check, Trash2, Target, ThumbsUp, ThumbsDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, playSuccessSound } from "@/lib/utils";

// ===== Types =====

export interface Skill {
  id: string;
  category: string;
  items: string[];
}

interface Message {
  role: "user" | "assistant";
  content: string;
  /** If set, show quick-reply buttons */
  quickReplies?: string[];
  /** Digging hint shown above the message */
  diggingHint?: string;
}

interface DetectedSkill {
  id: string;
  name: string;
  description: string;
  category: string;
  accepted: boolean;
  isNew?: boolean; // for toast animation
}

interface SkillToast {
  id: string;
  name: string;
  visible: boolean;
}

interface SkillHunterChatProps {
  isOpen: boolean;
  onClose: () => void;
  onNewSkillsFound: (skills: Skill[]) => void;
  lang: "fr" | "en";
}

// ===== Helpers =====

/** Detect if AI is "digging" deeper (asking probing questions) */
function detectDiggingHint(text: string, lang: "fr" | "en"): string | undefined {
  const lc = text.toLowerCase();
  const frenchDiggers = [
    { keywords: ["combien", "nombre", "quantité", "volume"], hint: "🎯 L'IA cherche à quantifier votre expérience" },
    { keywords: ["précise", "détail", "exemple", "concret", "illustr"], hint: "🔍 L'IA veut un exemple concret" },
    { keywords: ["pourquoi", "motivation", "raison"], hint: "💡 L'IA explore vos motivations" },
    { keywords: ["résultat", "impact", "amélioration", "réussi"], hint: "📊 L'IA cherche à mesurer vos résultats" },
    { keywords: ["équipe", "collabor", "manager", "encadr"], hint: "👥 L'IA explore votre travail d'équipe" },
    { keywords: ["outil", "logiciel", "technolog", "langage"], hint: "🛠️ L'IA identifie vos outils techniques" },
    { keywords: ["durée", "année", "mois", "temps", "fréquence", "souvent"], hint: "⏱️ L'IA évalue la durée de votre expérience" },
  ];
  const englishDiggers = [
    { keywords: ["how many", "amount", "quantity", "volume"], hint: "🎯 The AI is trying to quantify your experience" },
    { keywords: ["specific", "detail", "example", "illustrat"], hint: "🔍 The AI wants a concrete example" },
    { keywords: ["why", "motivation", "reason"], hint: "💡 The AI is exploring your motivations" },
    { keywords: ["result", "impact", "improvement", "achiev"], hint: "📊 The AI is measuring your results" },
    { keywords: ["team", "collaborat", "manage", "lead"], hint: "👥 The AI is exploring your teamwork" },
    { keywords: ["tool", "software", "technolog", "language"], hint: "🛠️ The AI is identifying your tech tools" },
    { keywords: ["duration", "year", "month", "time", "often", "frequent"], hint: "⏱️ The AI is assessing experience duration" },
  ];

  // Only activate on questions
  if (!text.includes("?")) return undefined;

  const diggers = lang === "fr" ? frenchDiggers : englishDiggers;
  for (const d of diggers) {
    if (d.keywords.some((k) => lc.includes(k))) return d.hint;
  }
  return undefined;
}

/** Detect if AI is proposing/confirming a skill (for quick replies) */
function detectQuickReplies(text: string, lang: "fr" | "en"): string[] | undefined {
  const lc = text.toLowerCase();
  const confirmPatterns = lang === "fr"
    ? ["est-ce que", "as-tu", "avais-tu", "utilises-tu", "maîtrises-tu", "sais-tu", "connais-tu", "c'est correct", "c'est bien ça", "je comprends bien"]
    : ["do you", "did you", "have you", "are you", "is that correct", "would you say"];

  if (!text.includes("?")) return undefined;
  if (confirmPatterns.some((p) => lc.includes(p))) {
    return lang === "fr"
      ? ["👍 Oui, exactement", "👎 Non, pas vraiment", "🔄 Plus ou moins"]
      : ["👍 Yes, exactly", "👎 No, not really", "🔄 More or less"];
  }
  return undefined;
}

// ===== Toast Notification =====

function SkillToastNotification({ toast }: { toast: SkillToast }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/20 border border-amber-400/30 text-amber-200 text-xs font-medium transition-all duration-500",
        toast.visible
          ? "animate-slide-in-right opacity-100 translate-x-0"
          : "opacity-0 translate-x-4"
      )}
    >
      <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
      <span>+1</span>
      <span className="font-semibold text-amber-300">{toast.name}</span>
    </div>
  );
}

// ===== Skill Card Component =====

function SkillCard({
  skill,
  onAccept,
  onDismiss,
  lang,
}: {
  skill: DetectedSkill;
  onAccept: () => void;
  onDismiss: () => void;
  lang: "fr" | "en";
}) {
  return (
    <div
      className={cn(
        "relative border-l-2 rounded-lg p-3 transition-all duration-300",
        skill.isNew && "animate-slide-in-right animate-golden-pulse",
        skill.accepted
          ? "border-l-emerald-400 bg-emerald-500/10"
          : "border-l-amber-400 bg-amber-500/5 hover:bg-amber-500/10"
      )}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          <span className="text-sm font-semibold text-white truncate">
            {skill.name}
          </span>
        </div>
        {skill.accepted && (
          <span className="text-[10px] text-emerald-400 font-medium bg-emerald-500/10 px-1.5 py-0.5 rounded-full flex-shrink-0">
            ✓ CV
          </span>
        )}
      </div>

      {/* Magic text */}
      {skill.description && (
        <p className="text-xs text-white/60 italic mt-1.5 leading-relaxed line-clamp-3">
          &ldquo;{skill.description}&rdquo;
        </p>
      )}

      {/* Category + Actions */}
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[10px] text-white/30 uppercase tracking-wider">
          {skill.category}
        </span>

        {!skill.accepted ? (
          <div className="flex gap-1">
            <button
              onClick={onAccept}
              className="text-[11px] flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 transition-colors"
            >
              <Check className="w-3 h-3" />
              {lang === "fr" ? "Ajouter" : "Add"}
            </button>
            <button
              onClick={onDismiss}
              className="text-[11px] flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 text-white/40 hover:bg-red-500/20 hover:text-red-300 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-emerald-400/60">
            {lang === "fr" ? "Ajoutée ✨" : "Added ✨"}
          </span>
        )}
      </div>
    </div>
  );
}

// ===== Main Component =====

export default function SkillHunterChat({
  isOpen,
  onClose,
  onNewSkillsFound,
  lang,
}: SkillHunterChatProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        lang === "fr"
          ? "Bonjour ! Je suis là pour t'aider à découvrir tes compétences cachées. Parle-moi de tes expériences passées, de tes projets ou de ce que tu aimes faire."
          : "Hello! I'm here to help you discover your hidden skills. Tell me about your past experiences, projects, or what you enjoy doing.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [detectedSkills, setDetectedSkills] = useState<DetectedSkill[]>([]);
  const [toasts, setToasts] = useState<SkillToast[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const skillsPanelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (skillsPanelRef.current) {
      skillsPanelRef.current.scrollTop = skillsPanelRef.current.scrollHeight;
    }
  }, [detectedSkills]);

  // Auto-dismiss toasts
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => {
      setToasts((prev) => prev.slice(1));
    }, 2500);
    return () => clearTimeout(timer);
  }, [toasts]);

  // Clear "isNew" flag after animation
  useEffect(() => {
    const newOnes = detectedSkills.filter((s) => s.isNew);
    if (newOnes.length === 0) return;
    const timer = setTimeout(() => {
      setDetectedSkills((prev) =>
        prev.map((s) => (s.isNew ? { ...s, isNew: false } : s))
      );
    }, 1500);
    return () => clearTimeout(timer);
  }, [detectedSkills]);

  // === Show toasts for new skills ===
  const showSkillToasts = useCallback((skills: DetectedSkill[]) => {
    const newToasts = skills.map((s) => ({
      id: s.id,
      name: s.name,
      visible: true,
    }));
    setToasts((prev) => [...prev, ...newToasts]);
  }, []);

  // === Accept a skill → push to profile ===
  const handleAcceptSkill = (skillId: string) => {
    setDetectedSkills((prev) =>
      prev.map((s) => (s.id === skillId ? { ...s, accepted: true } : s))
    );

    const skill = detectedSkills.find((s) => s.id === skillId);
    if (!skill) return;

    const profileSkill: Skill = {
      id: skill.id,
      category: skill.category || "Compétences Détectées",
      items: [skill.description || skill.name],
    };
    onNewSkillsFound([profileSkill]);
    playSuccessSound();
  };

  // === Dismiss a skill ===
  const handleDismissSkill = (skillId: string) => {
    setDetectedSkills((prev) => prev.filter((s) => s.id !== skillId));
  };

  // === Accept all pending skills ===
  const handleAcceptAll = () => {
    const pending = detectedSkills.filter((s) => !s.accepted);
    if (pending.length === 0) return;

    setDetectedSkills((prev) =>
      prev.map((s) => ({ ...s, accepted: true }))
    );

    const profileSkills: Skill[] = pending.map((s) => ({
      id: s.id,
      category: s.category || "Compétences Détectées",
      items: [s.description || s.name],
    }));
    onNewSkillsFound(profileSkills);
    playSuccessSound();
  };

  // === Quick reply handler ===
  const handleQuickReply = (reply: string) => {
    setInput(reply);
    // Auto-send after a tiny delay for visual feedback
    setTimeout(() => {
      setMessages((prev) => [...prev, { role: "user", content: reply }]);
      setInput("");
      sendMessageToBackend(reply);
    }, 100);
  };

  // === Core message send logic ===
  const sendMessageToBackend = async (messageText: string) => {
    setIsLoading(true);
    try {
      const response = await fetch("http://localhost:8000/profile/interview/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: messageText,
          history: messages,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: "Unknown error" }));
        throw new Error(errorData.detail || "Failed to send message");
      }

      const data = await response.json();

      // AI response text
      const aiMessage = data.response || data.message || "";
      if (aiMessage) {
        const diggingHint = detectDiggingHint(aiMessage, lang);
        const quickReplies = detectQuickReplies(aiMessage, lang);

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: aiMessage,
            diggingHint,
            quickReplies,
          },
        ]);
      }

      // Process detected skills → add to side panel + show toasts
      if (data.new_skills && data.new_skills.length > 0) {
        const newDetected: DetectedSkill[] = [];

        if (typeof data.new_skills[0] === "string") {
          for (const skillName of data.new_skills) {
            newDetected.push({
              id: Math.random().toString(36).substr(2, 9),
              name: skillName,
              description: "",
              category: "Détecté",
              accepted: false,
              isNew: true,
            });
          }
        } else {
          for (const s of data.new_skills) {
            newDetected.push({
              id: Math.random().toString(36).substr(2, 9),
              name: s.name || s.category || "Compétence",
              description: s.description || (s.items ? s.items.join(", ") : ""),
              category: s.category || "Détecté",
              accepted: false,
              isNew: true,
            });
          }
        }

        if (newDetected.length > 0) {
          setDetectedSkills((prev) => [...prev, ...newDetected]);
          showSkillToasts(newDetected);
          playSuccessSound();
        }
      }
    } catch (error: any) {
      let errorMessage = lang === "fr"
        ? "Désolé, j'ai eu un petit problème de connexion. Peux-tu répéter ?"
        : "Sorry, I had a connection issue. Can you repeat that?";

      if (error.message?.includes("Service not initialized") || error.message?.includes("API key")) {
        errorMessage = lang === "fr"
          ? "Le service IA n'est pas initialisé. Veuillez configurer la clé API dans les paramètres."
          : "AI service is not initialized. Please configure the API key in settings.";
      }

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: errorMessage },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // === Public send message (from input) ===
  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return;
    const userMessage = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    await sendMessageToBackend(userMessage);
  };

  if (!isOpen) return null;

  const pendingCount = detectedSkills.filter((s) => !s.accepted).length;
  const acceptedCount = detectedSkills.filter((s) => s.accepted).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <Card className="w-full max-w-4xl h-[85vh] max-h-[700px] flex flex-col bg-slate-900 border-purple-500/30 shadow-2xl shadow-purple-500/10 animate-in zoom-in-95 duration-300">
        {/* Header */}
        <CardHeader className="flex flex-row items-center justify-between border-b border-white/10 p-4 flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-white">
            <Wand2 className="w-5 h-5 text-purple-400" />
            Skill Hunter
            {detectedSkills.length > 0 && (
              <span className="ml-2 text-xs bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-normal">
                {acceptedCount}/{detectedSkills.length} {lang === "fr" ? "ajoutées" : "added"}
              </span>
            )}
          </CardTitle>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-white/50 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </Button>
        </CardHeader>

        {/* Split body */}
        <div className="flex-1 flex min-h-0">
          {/* ===== Left: Chat ===== */}
          <div className="flex-1 flex flex-col min-w-0 border-r border-white/5">
            {/* Messages */}
            <div
              className="flex-1 overflow-y-auto p-4 space-y-3"
              ref={scrollRef}
            >
              {messages.map((msg, idx) => (
                <div key={idx}>
                  {/* Digging hint */}
                  {msg.diggingHint && (
                    <div className="flex items-center gap-1.5 mb-1.5 ml-10 animate-in fade-in slide-in-from-left-3 duration-300">
                      <Target className="w-3 h-3 text-blue-400" />
                      <span className="text-[11px] text-blue-400/80 italic">
                        {msg.diggingHint}
                      </span>
                    </div>
                  )}

                  {/* Message bubble */}
                  <div
                    className={cn(
                      "flex gap-2.5 max-w-[90%]",
                      msg.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto"
                    )}
                  >
                    <div
                      className={cn(
                        "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                        msg.role === "user" ? "bg-purple-600" : "bg-blue-600"
                      )}
                    >
                      {msg.role === "user" ? (
                        <User className="w-3.5 h-3.5 text-white" />
                      ) : (
                        <Bot className="w-3.5 h-3.5 text-white" />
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

                      {/* Quick reply buttons */}
                      {msg.quickReplies && msg.role === "assistant" && idx === messages.length - 1 && !isLoading && (
                        <div className="flex flex-wrap gap-1.5 mt-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                          {msg.quickReplies.map((reply, rIdx) => (
                            <button
                              key={rIdx}
                              onClick={() => handleQuickReply(reply)}
                              className="text-xs px-3 py-1.5 rounded-full border border-white/15 text-white/70 hover:bg-purple-500/20 hover:text-purple-300 hover:border-purple-400/30 transition-all duration-200"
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

              {/* Loading indicator */}
              {isLoading && (
                <div className="flex gap-2.5 mr-auto max-w-[85%]">
                  <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0">
                    <Bot className="w-3.5 h-3.5 text-white" />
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
            <div className="p-3 border-t border-white/10 flex-shrink-0">
              <div className="flex gap-2">
                <Input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                  placeholder={
                    lang === "fr"
                      ? "Raconte-moi ton expérience..."
                      : "Tell me about your experience..."
                  }
                  className="bg-white/5 border-white/10 focus:border-purple-500 text-white placeholder:text-white/30"
                />
                <Button
                  onClick={handleSendMessage}
                  disabled={isLoading || !input.trim()}
                  className="bg-purple-600 hover:bg-purple-700 text-white"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

          {/* ===== Right: Detected Skills Panel ===== */}
          <div className="w-[300px] flex flex-col min-h-0 bg-black/20 max-sm:hidden">
            {/* Toast notifications */}
            {toasts.length > 0 && (
              <div className="absolute right-8 top-20 z-10 space-y-2 pointer-events-none">
                {toasts.map((t) => (
                  <SkillToastNotification key={t.id} toast={t} />
                ))}
              </div>
            )}

            {/* Panel header */}
            <div className="p-3 border-b border-white/5 flex-shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white/70 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  {lang === "fr" ? "Compétences" : "Skills"}
                </h3>
                {acceptedCount > 0 && (
                  <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">
                    {acceptedCount} ✓
                  </span>
                )}
              </div>
              {pendingCount > 0 && (
                <button
                  onClick={handleAcceptAll}
                  className="mt-2 w-full text-[11px] py-1.5 rounded-md bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition-colors flex items-center justify-center gap-1"
                >
                  <Check className="w-3 h-3" />
                  {lang === "fr"
                    ? `Tout ajouter au CV (${pendingCount})`
                    : `Add all to CV (${pendingCount})`}
                </button>
              )}
            </div>

            {/* Skill cards list */}
            <div
              className="flex-1 overflow-y-auto p-3 space-y-2"
              ref={skillsPanelRef}
            >
              {detectedSkills.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-4">
                  <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mb-3">
                    <Sparkles className="w-5 h-5 text-white/15" />
                  </div>
                  <p className="text-xs text-white/30 leading-relaxed">
                    {lang === "fr"
                      ? "Raconte ton parcours. Les compétences détectées apparaîtront ici ✨"
                      : "Tell your story. Detected skills will appear here ✨"}
                  </p>
                </div>
              ) : (
                detectedSkills.map((skill) => (
                  <SkillCard
                    key={skill.id}
                    skill={skill}
                    onAccept={() => handleAcceptSkill(skill.id)}
                    onDismiss={() => handleDismissSkill(skill.id)}
                    lang={lang}
                  />
                ))
              )}
            </div>

            {/* Panel footer stats */}
            {detectedSkills.length > 0 && (
              <div className="p-3 border-t border-white/5 flex-shrink-0">
                <div className="flex items-center justify-between text-[10px] text-white/30">
                  <span>{detectedSkills.length} {lang === "fr" ? "détectée(s)" : "detected"}</span>
                  <span>{acceptedCount} {lang === "fr" ? "au CV" : "in CV"}</span>
                </div>
                {/* Progress bar */}
                <div className="mt-1.5 h-1 bg-white/5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 rounded-full transition-all duration-500"
                    style={{
                      width: `${detectedSkills.length > 0 ? (acceptedCount / detectedSkills.length) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
