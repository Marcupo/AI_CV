"use client";

import { useState, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Loader2, Eye, EyeOff, AlertOctagon, AlertTriangle } from "lucide-react";
import axios from "axios";

// ──────────────────────────── Model catalogues ────────────────────────────

// Catalogue des modèles gratuits OpenRouter.
// Pour vérifier / mettre à jour les IDs : https://openrouter.ai/models?q=free&order=context-high-to-low
const OPENROUTER_MODELS = [
  { id: "qwen/qwen3-next-80b-a3b-instruct:free", name: "Qwen: Qwen3 Next 80B A3B Instruct", context: 262144 },
  { id: "qwen/qwen3-coder:free", name: "Qwen: Qwen3 Coder 480B A35B", context: 262000 },
  { id: "stepfun/step-3.5-flash:free", name: "StepFun: Step 3.5 Flash", context: 256000 },
  { id: "nvidia/nemotron-3-nano-30b-a3b:free", name: "NVIDIA: Nemotron 3 Nano 30B A3B", context: 256000 },
  { id: "nvidia/llama-nemotron-embed-vl-1b-v2:free", name: "NVIDIA: Llama Nemotron Embed VL 1B V2", context: 131072 },
  { id: "arcee-ai/trinity-mini:free", name: "Arcee AI: Trinity Mini", context: 131072 },
  { id: "openai/gpt-oss-120b:free", name: "OpenAI: gpt-oss-120b", context: 131072 },
  { id: "openai/gpt-oss-20b:free", name: "OpenAI: gpt-oss-20b", context: 131072 },
  { id: "z-ai/glm-4.5-air:free", name: "Z.ai: GLM 4.5 Air", context: 131072 },
  { id: "google/gemma-3-27b-it:free", name: "Google: Gemma 3 27B", context: 131072 },
  { id: "meta-llama/llama-3.2-3b-instruct:free", name: "Meta: Llama 3.2 3B Instruct", context: 131072 },
  { id: "nousresearch/hermes-3-llama-3.1-405b:free", name: "Nous: Hermes 3 405B Instruct", context: 131072 },
  { id: "arcee-ai/trinity-large-preview:free", name: "Arcee AI: Trinity Large Preview", context: 131000 },
  { id: "upstage/solar-pro-3:free", name: "Upstage: Solar Pro 3", context: 128000 },
  { id: "nvidia/nemotron-nano-12b-v2-vl:free", name: "NVIDIA: Nemotron Nano 12B 2 VL", context: 128000 },
  { id: "nvidia/nemotron-nano-9b-v2:free", name: "NVIDIA: Nemotron Nano 9B V2", context: 128000 },
  { id: "mistralai/mistral-small-3.1-24b-instruct:free", name: "Mistral: Mistral Small 3.1 24B", context: 128000 },
  { id: "meta-llama/llama-3.3-70b-instruct:free", name: "Meta: Llama 3.3 70B Instruct", context: 128000 },
  { id: "qwen/qwen3-4b:free", name: "Qwen: Qwen3 4B", context: 40960 },
  { id: "liquid/lfm-2.5-1.2b-thinking:free", name: "LiquidAI: LFM2.5-1.2B-Thinking", context: 32768 },
  { id: "liquid/lfm-2.5-1.2b-instruct:free", name: "LiquidAI: LFM2.5-1.2B-Instruct", context: 32768 },
  { id: "venice/uncensored:free", name: "Venice: Uncensored", context: 32768 },
  { id: "google/gemma-3-4b-it:free", name: "Google: Gemma 3 4B", context: 32768 },
  { id: "google/gemma-3-12b-it:free", name: "Google: Gemma 3 12B", context: 32768 },
  { id: "google/gemma-3n-e2b-it:free", name: "Google: Gemma 3n 2B", context: 8192 },
  { id: "google/gemma-3n-e4b-it:free", name: "Google: Gemma 3n 4B", context: 8192 },
];

const ANTIGRAVITY_MODELS = [
  { id: "g-3-flash", name: "Gemini 3 Flash" },
  { id: "g-3-pro-high", name: "Gemini 3 Pro High" },
];

// ──────────────────────────── Types ────────────────────────────

type Provider = "openrouter" | "antigravity";

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: "fr" | "en";
  backendStatus: "online" | "offline";
}

// ──────────────────────────── Component ────────────────────────────

export default function SettingsModal({
  open,
  onOpenChange,
  lang,
  backendStatus,
}: SettingsModalProps) {
  const [provider, setProvider] = useState<Provider>("openrouter");
  const [openrouterApiKey, setOpenrouterApiKey] = useState("");
  const [antigravityApiKey, setAntigravityApiKey] = useState("");
  const [model, setModel] = useState(OPENROUTER_MODELS[0].id);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // ─────────── Fetch current settings when modal opens ───────────

  useEffect(() => {
    if (!open || backendStatus !== "online") return;

    let cancelled = false;
    const fetchSettings = async () => {
      setLoading(true);
      try {
        const { data } = await axios.get("http://localhost:8000/settings");
        if (cancelled) return;

        const p: Provider =
          data.provider === "antigravity" ? "antigravity" : "openrouter";
        setProvider(p);

        if (data.openrouter_api_key) setOpenrouterApiKey(data.openrouter_api_key);
        if (data.antigravity_api_key) setAntigravityApiKey(data.antigravity_api_key);

        // Legacy key support
        if (data.OPENROUTER_API_KEY && !data.openrouter_api_key) {
          setOpenrouterApiKey(data.OPENROUTER_API_KEY);
        }

        if (data.model || data.MODEL) {
          setModel(data.model || data.MODEL);
        }
      } catch {
        // silently fail – offline indicator already shown
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchSettings();
    return () => {
      cancelled = true;
    };
  }, [open, backendStatus]);

  // ─────────── Provider switch handler ───────────

  const handleProviderChange = (newProvider: Provider) => {
    setProvider(newProvider);
    setSaveMessage("");
    // Reset model to the first of the new provider's list
    if (newProvider === "antigravity") {
      setModel(ANTIGRAVITY_MODELS[0].id);
    } else {
      setModel(OPENROUTER_MODELS[0].id);
    }
  };

  // ─────────── Save handler ───────────

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage("");

    try {
      const formData = new FormData();
      formData.append("provider", provider);
      formData.append("model", model);

      if (provider === "openrouter" && openrouterApiKey) {
        formData.append("openrouter_api_key", openrouterApiKey);
      }
      if (provider === "antigravity" && antigravityApiKey) {
        formData.append("antigravity_api_key", antigravityApiKey);
      }

      const response = await axios.post(
        "http://localhost:8000/settings",
        formData,
      );

      if (response.status === 200) {
        setSaveMessage(lang === "fr" ? "✓ Sauvegardé" : "✓ Saved");
        setTimeout(() => setSaveMessage(""), 2500);
      }
    } catch {
      setSaveMessage(
        lang === "fr" ? "✗ Erreur de connexion" : "✗ Connection error",
      );
    } finally {
      setSaving(false);
    }
  };

  // ─────────── Factory Reset handler ───────────

  const handleFactoryReset = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 5000); // Reset confirmation after 5 seconds if not confirmed
      return;
    }

    setSaving(true);
    setSaveMessage("");

    try {
      const response = await axios.post(
        "http://localhost:8000/profile/factory-reset"
      );

      if (response.status === 200) {
        localStorage.clear();
        window.location.reload();
      }
    } catch {
      setSaveMessage(
        lang === "fr" ? "✗ Erreur de réinitialisation" : "✗ Reset error",
      );
      setSaving(false);
      setConfirmReset(false);
    }
  };

  // ─────────── Derived ───────────

  const models =
    provider === "antigravity" ? ANTIGRAVITY_MODELS : OPENROUTER_MODELS;

  const t = {
    title: lang === "fr" ? "Paramètres IA" : "AI Settings",
    provider: lang === "fr" ? "Fournisseur" : "Provider",
    apiKey:
      provider === "openrouter"
        ? "OpenRouter API Key"
        : "Antigravity API Key",
    apiPlaceholder:
      provider === "openrouter" ? "sk-or-v1-..." : "ag-...",
    model: lang === "fr" ? "Modèle" : "Model",
    save: lang === "fr" ? "Enregistrer" : "Save",
    saving: lang === "fr" ? "Sauvegarde..." : "Saving...",
    backendRequired:
      lang === "fr"
        ? "Backend requis pour sauvegarder"
        : "Backend required to save",
    close: lang === "fr" ? "Fermer" : "Close",
  };

  // ─────────── Render ───────────

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        {/* Overlay */}
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />

        {/* Content */}
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-slate-900/95 backdrop-blur-2xl shadow-2xl shadow-purple-900/30 p-6 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 focus:outline-none">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <Dialog.Title className="text-lg font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              {t.title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition-colors"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          {/* Loading state */}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
            </div>
          ) : (
            <div className="space-y-5">
              {/* ─── Provider toggle ─── */}
              <div>
                <label className="text-xs font-medium text-white/60 block mb-2">
                  {t.provider}
                </label>
                <div className="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                  {(["openrouter", "antigravity"] as Provider[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => handleProviderChange(p)}
                      className={`flex-1 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-300 ${
                        provider === p
                          ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/25"
                          : "text-white/50 hover:text-white/80 hover:bg-white/5"
                      }`}
                    >
                      {p === "openrouter" ? "OpenRouter" : "Antigravity"}
                    </button>
                  ))}
                </div>
              </div>

              {/* ─── API Key ─── */}
              <div>
                <label
                  htmlFor="settings-api-key"
                  className="text-xs font-medium text-white/60 block mb-1.5"
                >
                  {t.apiKey}
                </label>
                <div className="relative">
                  <input
                    id="settings-api-key"
                    type={showApiKey ? "text" : "password"}
                    value={
                      provider === "openrouter"
                        ? openrouterApiKey
                        : antigravityApiKey
                    }
                    onChange={(e) =>
                      provider === "openrouter"
                        ? setOpenrouterApiKey(e.target.value)
                        : setAntigravityApiKey(e.target.value)
                    }
                    placeholder={t.apiPlaceholder}
                    className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2.5 pr-10 text-sm text-white placeholder-white/40 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-400/20 transition-colors"
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/80 transition-colors"
                    aria-label={showApiKey ? (lang === "fr" ? "Masquer la clé" : "Hide key") : (lang === "fr" ? "Afficher la clé" : "Show key")}
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* ─── Model select ─── */}
              <div>
                <label
                  htmlFor="settings-model"
                  className="text-xs font-medium text-white/60 block mb-1.5"
                >
                  {t.model}
                </label>
                <select
                  id="settings-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-400/20 transition-colors"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id} className="bg-gray-900">
                      {m.name}
                      {"context" in m
                        ? ` (${Math.round((m as { context: number }).context / 1024)}k)`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* ─── Save button ─── */}
              <button
                onClick={handleSave}
                disabled={saving || backendStatus === "offline"}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-2.5 rounded-lg transition-all text-sm flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2 focus:ring-offset-slate-900"
              >
                {saving && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                {saving
                  ? t.saving
                  : saveMessage || t.save}
              </button>

              {backendStatus === "offline" && (
                <p className="text-xs text-red-400 text-center" role="alert">
                  {t.backendRequired}
                </p>
              )}

              {/* ─── Danger Zone ─── */}
              <div className="pt-6 mt-2 border-t border-white/10">
                <h4 className="text-red-400 font-bold text-sm mb-3 flex items-center justify-center gap-2">
                  <AlertOctagon className="w-4 h-4" />
                  {lang === "fr" ? "Zone de Danger" : "Danger Zone"}
                </h4>
                <button
                  onClick={handleFactoryReset}
                  disabled={saving || backendStatus === "offline"}
                  className={`w-full font-medium py-2.5 rounded-lg transition-all text-sm flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 ${
                    confirmReset
                      ? "bg-red-600 hover:bg-red-700 text-white focus:ring-red-500 animate-pulse"
                      : "bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 focus:ring-red-400"
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  {confirmReset 
                    ? (lang === "fr" ? "Êtes-vous sûr ?" : "Are you sure?") 
                    : (lang === "fr" ? "Réinitialisation Complète" : "Factory Reset")}
                </button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
