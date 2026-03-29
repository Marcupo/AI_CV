"use client";

import { useAppStore } from "@/stores/useAppStore";
import type { AgentIdentifier, AgentState } from "@/types/cv-generator";

// ─── Pipeline Agents Definition ─────────────────────────────────────────────

const PIPELINE_AGENTS: {
  id: AgentIdentifier;
  labelFr: string;
  icon: string;
}[] = [
  { id: "architect", labelFr: "Architecte", icon: "🏗️" },
  { id: "writer",    labelFr: "Rédacteur",  icon: "✍️" },
  { id: "auditor",   labelFr: "Auditeur",   icon: "🔍" },
  { id: "interrogator", labelFr: "Interrogateur", icon: "❓" },
  { id: "gatekeeper", labelFr: "Gatekeeper", icon: "🛡️" },
];

// ─── Style Helpers ───────────────────────────────────────────────────────────

function ringStyles(state: AgentState): string {
  switch (state) {
    case "running":
      return "border-violet-400 bg-violet-500/20 text-violet-300 shadow-[0_0_12px_2px_rgba(139,92,246,0.4)] animate-pulse";
    case "completed":
      return "border-emerald-500 bg-emerald-500/15 text-emerald-300 shadow-[0_0_8px_1px_rgba(52,211,153,0.3)]";
    case "error":
      return "border-red-500 bg-red-500/15 text-red-400";
    case "suspended":
      return "border-amber-500 bg-amber-500/15 text-amber-300";
    default: // pending
      return "border-white/10 bg-white/5 text-white/30";
  }
}

function connectorStyles(state: AgentState): string {
  switch (state) {
    case "completed":
      return "bg-gradient-to-r from-emerald-500 to-emerald-500/70";
    case "running":
      return "bg-violet-500/50";
    case "error":
      return "bg-red-500/50";
    default:
      return "bg-white/10";
  }
}

function statusLabel(state: AgentState): string {
  switch (state) {
    case "running":   return "En cours...";
    case "completed": return "Terminé";
    case "error":     return "Erreur";
    case "suspended": return "En attente";
    default:          return "";
  }
}

// ─── Component ───────────────────────────────────────────────────────────────

interface HorizontalAgentStepperProps {
  /** When true, renders the agent label column in English (unused by default). */
  lang?: "fr" | "en";
}

export default function HorizontalAgentStepper({
  lang = "fr",
}: HorizontalAgentStepperProps) {
  const agentStatuses  = useAppStore((s) => s.agentStatuses);
  const agentMessages  = useAppStore((s) => s.agentMessages);
  const isSseConnected = useAppStore((s) => s.isSseConnected);

  // ── Infer the "highest reached" index so all prior steps become completed ──
  let highestReachedIndex = -1;
  for (let i = PIPELINE_AGENTS.length - 1; i >= 0; i--) {
    if (agentStatuses[PIPELINE_AGENTS[i].id] !== "pending") {
      highestReachedIndex = i;
      break;
    }
  }

  // Active running agent (for the message banner)
  const runningAgent = PIPELINE_AGENTS.find(
    (a) => agentStatuses[a.id] === "running"
  );
  const runningMessage = runningAgent ? agentMessages[runningAgent.id] : "";

  return (
    <div className="w-full space-y-4">
      {/* Connection indicator */}
      {isSseConnected && (
        <div className="flex items-center gap-2 text-xs text-violet-400/80">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
          Flux temps réel connecté
        </div>
      )}

      {/* Stepper row */}
      <div className="flex items-center w-full gap-1">
        {PIPELINE_AGENTS.map((agent, idx) => {
          const rawState = agentStatuses[agent.id];
          const effectiveState: AgentState =
            idx < highestReachedIndex && rawState === "pending"
              ? "completed"
              : rawState;

          const isRunning = effectiveState === "running";

          return (
            <div key={agent.id} className="flex items-center flex-1 min-w-0">
              {/* Step node */}
              <div className="flex flex-col items-center gap-1.5 min-w-0 flex-1">
                {/* Circle */}
                <div
                  className={`relative w-12 h-12 rounded-full border-2 flex items-center justify-center text-base font-bold transition-all duration-500 ${ringStyles(effectiveState)}`}
                >
                  {isRunning && (
                    <span className="absolute inset-0 rounded-full border-2 border-violet-400 animate-ping opacity-40" />
                  )}
                  {effectiveState === "completed" ? (
                    <span className="text-emerald-300 text-lg">✓</span>
                  ) : effectiveState === "error" ? (
                    <span>✕</span>
                  ) : (
                    <span className={isRunning ? "animate-spin" : ""}>
                      {agent.icon}
                    </span>
                  )}
                </div>

                {/* Label */}
                <span
                  className={`text-xs truncate max-w-[88px] text-center leading-tight transition-colors duration-300 ${
                    effectiveState === "running"
                      ? "text-violet-300 font-medium"
                      : effectiveState === "completed"
                      ? "text-emerald-400/80"
                      : "text-white/40"
                  }`}
                >
                  {agent.labelFr}
                </span>

                {/* State badge */}
                <span
                  className={`text-[10px] leading-none transition-opacity duration-300 ${
                    effectiveState !== "pending" ? "opacity-80" : "opacity-0"
                  } ${
                    effectiveState === "completed"
                      ? "text-emerald-400"
                      : effectiveState === "running"
                      ? "text-violet-300"
                      : effectiveState === "error"
                      ? "text-red-400"
                      : "text-amber-300"
                  }`}
                >
                  {statusLabel(effectiveState)}
                </span>
              </div>

              {/* Connector line (skip after last) */}
              {idx < PIPELINE_AGENTS.length - 1 && (
                <div
                  className={`flex-none w-4 h-0.5 mx-0.5 rounded-full transition-all duration-500 ${connectorStyles(effectiveState)}`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Live message banner for the current running agent */}
      <div
        className={`transition-all duration-300 overflow-hidden ${
          runningMessage ? "max-h-16 opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <p className="text-xs text-white/50 italic leading-relaxed px-1 border-l-2 border-violet-500/40 pl-3">
          {runningMessage}
        </p>
      </div>
    </div>
  );
}
