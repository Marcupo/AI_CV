"use client";

import {
  Send, Bot, User, Sparkles, Check, Trash2, RefreshCw, AlertCircle,
  CheckCircle, Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useProfileChat } from "./useProfileChat";
import ProposalCardUI, { renderMarkdown } from "./proposal/ProposalCardUI";
import { TYPE_CONFIG } from "./proposal/types";
import type { ProfileAIAssistantProps } from "./proposal/types";

export default function ProfileAIAssistant({ lang, onProfileUpdated }: ProfileAIAssistantProps) {
  const {
    input, setInput, isLoading,
    showResetConfirm, setShowResetConfirm,
    showAllDone,
    scrollRef, panelRef, messagesEndRef,
    pending, acceptedCards, rejectedCards, chatMessages,
    handleAccept, handleReject, handleRestore,
    handleAcceptAll, handleSend, handleQuickReply, handleRetry, handleReset,
  } = useProfileChat(lang, onProfileUpdated);

  const topicChips = lang === "fr" ? [
    { emoji: "ðŸŽ“", label: "Parler de mes Ã©tudes",   text: "Je voudrais ajouter une formation ou un diplÃ´me" },
    { emoji: "ðŸ’¼", label: "Ajouter une expÃ©rience", text: "J'ai une expÃ©rience professionnelle Ã  ajouter" },
    { emoji: "âš½", label: "Mes hobbies",            text: "Je voudrais parler de mes centres d'intÃ©rÃªt et loisirs" },
    { emoji: "ðŸ› ï¸", label: "Skills techniques",      text: "Je voudrais ajouter mes compÃ©tences techniques" },
    { emoji: "ðŸŒ", label: "Mes langues",            text: "Je voudrais ajouter les langues que je parle" },
  ] : [
    { emoji: "ðŸŽ“", label: "My education",   text: "I'd like to add a degree or certification" },
    { emoji: "ðŸ’¼", label: "Add experience", text: "I have a work experience to add" },
    { emoji: "âš½", label: "My hobbies",     text: "I'd like to talk about my hobbies and interests" },
    { emoji: "ðŸ› ï¸", label: "Tech skills",   text: "I'd like to add my technical skills" },
    { emoji: "ðŸŒ", label: "My languages",   text: "I'd like to add the languages I speak" },
  ];

  return (
    <div className="grid grid-cols-12 gap-4 h-full">

      {/* ===== Left: Chat (col-span-5) ===== */}
      <div className="col-span-5 flex flex-col bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
        {/* Chat Header */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-white/5 flex-shrink-0">
          <span className="text-xs text-white/40">{chatMessages.length} messages</span>
          <div className="relative">
            {showResetConfirm ? (
              <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-2 duration-200">
                <span className="text-xs text-white/50">{lang === "fr" ? "Effacer l'historique ?" : "Clear history?"}</span>
                <button onClick={handleReset} className="text-[11px] px-2 py-0.5 rounded bg-red-500/20 text-red-300 hover:bg-red-500/30 transition-colors">
                  {lang === "fr" ? "Oui" : "Yes"}
                </button>
                <button onClick={() => setShowResetConfirm(false)} className="text-[11px] px-2 py-0.5 rounded bg-white/5 text-white/40 hover:bg-white/10 transition-colors">
                  {lang === "fr" ? "Non" : "No"}
                </button>
              </div>
            ) : (
              <button onClick={() => setShowResetConfirm(true)} className="p-1.5 rounded-md text-white/60 hover:text-white/90 hover:bg-white/10 transition-all" title={lang === "fr" ? "RÃ©initialiser" : "Reset"}>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto min-h-0 p-4 space-y-3" ref={scrollRef}>
          {chatMessages.map((msg, idx) => (
            <div key={idx}>
              <div className={cn("flex gap-2.5", msg.role === "user" ? "ml-auto flex-row-reverse max-w-[75%]" : "mr-auto max-w-[85%]")}>
                <div className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                  msg.isError ? "bg-red-600" : msg.role === "user" ? "bg-purple-600" : "bg-gradient-to-br from-blue-600 to-purple-600"
                )}>
                  {msg.isError ? <AlertCircle className="w-3.5 h-3.5 text-white" /> : msg.role === "user" ? <User className="w-3.5 h-3.5 text-white" /> : <Bot className="w-3.5 h-3.5 text-white" />}
                </div>
                <div>
                  <div className={cn(
                    "px-4 py-3 rounded-2xl text-sm leading-relaxed",
                    msg.isError ? "bg-red-500/15 text-red-200 border border-red-500/20 rounded-tl-none" :
                    msg.role === "user" ? "bg-gradient-to-br from-purple-500 to-purple-700 text-white rounded-tr-none shadow-lg shadow-purple-500/10" : "bg-white/[0.07] text-white/90 rounded-tl-none border border-white/5"
                  )}>
                    {renderMarkdown(msg.content)}
                  </div>
                  {msg.isError && msg.failedMessage && (
                    <button
                      onClick={() => handleRetry(msg.failedMessage!, idx)}
                      disabled={isLoading}
                      className="mt-1.5 text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-red-500/20 text-red-300/80 hover:bg-red-500/15 hover:text-red-200 transition-all disabled:opacity-40"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {lang === "fr" ? "RÃ©essayer" : "Retry"}
                    </button>
                  )}
                  {msg.quickReplies && msg.role === "assistant" && !msg.isError && idx === chatMessages.length - 1 && !isLoading && (
                    <div className="flex flex-wrap gap-1.5 mt-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      {msg.quickReplies.map((r, i) => (
                        <button key={i} onClick={() => handleQuickReply(r)} className="text-xs px-3 py-1.5 rounded-full border border-white/15 text-white/70 hover:bg-purple-500/20 hover:text-purple-300 hover:border-purple-400/30 transition-all">
                          {r}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex gap-2.5 mr-auto">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center flex-shrink-0">
                <Bot className="w-3.5 h-3.5 text-white" />
              </div>
              <div className="bg-white/10 p-3 rounded-2xl rounded-tl-none flex gap-1 items-center">
                <span className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 bg-white/50 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="flex-shrink-0 p-3 border-t border-white/10">
          <div className="flex gap-2 max-w-3xl mx-auto">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder={lang === "fr" ? "Raconte-moi ton parcours..." : "Tell me about your journey..."}
              className="flex-1 bg-white/5 border border-white/10 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/30 outline-none transition-all"
            />
            <button data-testid="send-button" onClick={handleSend} disabled={isLoading || !input.trim()} className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors">
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ===== Right: Dynamic Stack (col-span-7) ===== */}
      <div className="col-span-7 flex flex-col bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
        <div className="flex-1 overflow-y-auto" ref={panelRef}>

          {/* Pending Suggestions */}
          {pending.length > 0 && (
            <div className="sticky top-0 z-10 bg-black/80 backdrop-blur-xl border-b border-white/10">
              <div className="p-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white/70 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  {lang === "fr" ? "Nouvelles suggestions" : "New Suggestions"}
                  <span className="text-[10px] text-amber-300 bg-amber-500/10 px-1.5 py-0.5 rounded-full ml-1">{pending.length}</span>
                </h3>
                <button onClick={handleAcceptAll} className="text-[11px] px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600/20 to-emerald-500/10 text-emerald-300 hover:from-emerald-600/30 transition-all flex items-center gap-1.5 font-semibold border border-emerald-500/20 hover:border-emerald-400/40">
                  <Check className="w-3 h-3" />
                  {lang === "fr" ? `Tout valider (${pending.length})` : `Accept all (${pending.length})`}
                </button>
              </div>
              <div className="px-3 pb-3 grid grid-cols-2 gap-2.5">
                {pending.map(card => (
                  <ProposalCardUI key={card.id} card={card} onAccept={() => handleAccept(card.id)} onReject={() => handleReject(card.id)} lang={lang} />
                ))}
              </div>
            </div>
          )}

          {/* Success Banner */}
          {showAllDone && pending.length === 0 && (
            <div className="mx-3 mt-3 px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500/15 to-emerald-600/10 border border-emerald-500/20 flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-300">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span className="text-sm text-emerald-300 font-medium">
                {lang === "fr" ? "Tout est Ã  jour ! âœ¨" : "All up to date! âœ¨"}
              </span>
            </div>
          )}

          {/* Topic Chips (empty state) */}
          {pending.length === 0 && acceptedCards.length === 0 && rejectedCards.length === 0 && !showAllDone && (
            <div className="p-4">
              <p className="text-xs text-white/40 font-medium mb-3">
                {lang === "fr" ? "De quoi on parle maintenant ?" : "What shall we talk about?"}
              </p>
              <div className="flex flex-wrap gap-2">
                {topicChips.map((chip, i) => (
                  <button
                    key={i}
                    onClick={() => { setInput(chip.text); scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }}
                    className="text-xs px-3 py-2 rounded-full bg-white/5 border border-white/10 text-white/60 hover:bg-purple-500/15 hover:text-purple-300 hover:border-purple-400/30 transition-all flex items-center gap-1.5"
                  >
                    <span>{chip.emoji}</span>{chip.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Built Profile History */}
          {(acceptedCards.length > 0 || rejectedCards.length > 0) && (
            <div className="p-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-white/40 uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400/50" />
                  {lang === "fr" ? "Profil construit" : "Built Profile"}
                  {acceptedCards.length > 0 && (
                    <span className="text-[10px] text-emerald-400/60 bg-emerald-500/10 px-1.5 py-0.5 rounded-full">{acceptedCards.length}</span>
                  )}
                </h3>
              </div>

              <div className="space-y-1.5">
                {acceptedCards.map(card => {
                  const cfg = TYPE_CONFIG[card.type] || TYPE_CONFIG.skill;
                  const Icon = cfg.icon;
                  const d = card.raw?.data || card.raw || {};
                  const label = d.name || d.language || d.role || d.degree || card.title;
                  return (
                    <div key={card.id} className="group/item flex items-center gap-2.5 px-3 py-2 rounded-lg bg-white/[0.03] hover:bg-white/[0.06] transition-all border border-transparent hover:border-white/10">
                      <div className={cn("p-1.5 rounded-md flex items-center justify-center w-7 h-7", cfg.bg, "ring-1 ring-white/5")}>
                        {card.emoji ? (
                          <span className="text-sm leading-none">{card.emoji}</span>
                        ) : (
                          <Icon className={cn("w-3 h-3", cfg.color)} />
                        )}
                      </div>
                      <span className="text-[12px] text-white/70 truncate flex-1 font-medium">{label}</span>
                      <span className={cn("text-[9px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full", cfg.bg, cfg.color)}>
                        {lang === "fr" ? cfg.labelFr : cfg.label}
                      </span>
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-400/50 flex-shrink-0" />
                      <button className="hidden group-hover/item:flex items-center p-1 rounded-md hover:bg-red-500/15 text-white/20 hover:text-red-400 transition-all flex-shrink-0">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}

                {rejectedCards.length > 0 && acceptedCards.length > 0 && (
                  <div className="border-t border-white/5 my-2" />
                )}

                {rejectedCards.map(card => {
                  const cfg = TYPE_CONFIG[card.type] || TYPE_CONFIG.skill;
                  const Icon = cfg.icon;
                  const d = card.raw?.data || card.raw || {};
                  const label = d.name || d.language || d.role || d.degree || card.title;
                  return (
                    <div key={card.id} className="group/rej flex items-center gap-2.5 px-3 py-2 rounded-lg opacity-70 border-l-2 border-red-400/30 bg-white/[0.02] hover:bg-white/[0.04] transition-all">
                      <div className="p-1.5 rounded-md bg-white/[0.03] ring-1 ring-white/5 grayscale flex items-center justify-center w-7 h-7">
                        {card.emoji ? (
                          <span className="text-sm leading-none">{card.emoji}</span>
                        ) : (
                          <Icon className="w-3 h-3 text-white/40" />
                        )}
                      </div>
                      <span className="text-[12px] text-white/50 truncate flex-1 line-through">{label}</span>
                      <span className="text-[9px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-500/10 text-red-300/60">
                        {lang === "fr" ? "RefusÃ©" : "Rejected"}
                      </span>
                      <button onClick={() => handleRestore(card.id)} className="hidden group-hover/rej:flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-amber-500/15 text-white/30 hover:text-amber-300 transition-all flex-shrink-0 text-[10px]">
                        <Undo2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

