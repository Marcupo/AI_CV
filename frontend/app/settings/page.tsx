"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Save, Key, Box, ArrowLeft } from "lucide-react";

interface Settings {
  OPENROUTER_API_KEY?: string;
  MODEL?: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<Settings>({
    OPENROUTER_API_KEY: "",
    MODEL: "anthropic/claude-3.5-sonnet",
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    // Load existing settings
    const loadSettings = async () => {
      try {
        const response = await fetch("http://localhost:8000/settings");
        const data = await response.json();
        setSettings((prev) => ({
          ...prev,
          ...data,
        }));
      } catch (error) {
        console.error("Failed to load settings:", error);
      }
    };
    loadSettings();
  }, []);

  const handleSave = async () => {
    setLoading(true);
    setMessage("");
    
    try {
      const formData = new FormData();
      if (settings.OPENROUTER_API_KEY) {
        formData.append("openrouter_api_key", settings.OPENROUTER_API_KEY);
      }
      if (settings.MODEL) {
        formData.append("model", settings.MODEL);
      }

      const response = await fetch("http://localhost:8000/settings", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        setMessage("Settings saved successfully!");
        setTimeout(() => {
          router.push("/canvas");
        }, 1500);
      } else {
        setMessage("Failed to save settings");
      }
    } catch (error) {
      setMessage("Error: " + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <Button
          variant="ghost"
          onClick={() => router.push("/")}
          className="mb-6 text-white/70 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Home
        </Button>

        <Card className="bg-black/40 backdrop-blur-xl border-white/10 shadow-2xl">
          <CardHeader>
            <CardTitle className="text-2xl font-bold text-white flex items-center gap-2">
              <Key className="w-6 h-6 text-purple-400" />
              Settings
            </CardTitle>
          </CardHeader>
          
          <CardContent className="space-y-6">
            <div>
              <Label className="text-white/80 flex items-center gap-2 mb-2">
                <Key className="w-4 h-4" />
                OpenRouter API Key
              </Label>
              <Input
                type="password"
                placeholder="sk-or-v1-..."
                value={settings.OPENROUTER_API_KEY || ""}
                onChange={(e) =>
                  setSettings({ ...settings, OPENROUTER_API_KEY: e.target.value })
                }
                className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
              />
              <p className="text-sm text-white/50 mt-1">
                Get your API key at <a href="https://openrouter.ai" target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:underline">openrouter.ai</a>
              </p>
            </div>

            <div>
              <Label className="text-white/80 flex items-center gap-2 mb-2">
                <Box className="w-4 h-4" />
                AI Model
              </Label>
              <Input
                type="text"
                placeholder="anthropic/claude-3.5-sonnet"
                value={settings.MODEL || ""}
                onChange={(e) =>
                  setSettings({ ...settings, MODEL: e.target.value })
                }
                className="bg-white/10 border-white/20 text-white placeholder-white/40 focus:border-purple-400"
              />
              <p className="text-sm text-white/50 mt-1">
                Examples: anthropic/claude-3.5-sonnet, google/gemini-2.0-flash-thinking-exp, openai/gpt-4o-mini
              </p>
            </div>

            {message && (
              <div className={`p-3 rounded-lg ${
                message.includes("success") 
                  ? "bg-green-500/20 text-green-300" 
                  : "bg-red-500/20 text-red-300"
              }`}>
                {message}
              </div>
            )}

            <Button
              onClick={handleSave}
              disabled={loading}
              className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-semibold py-3 rounded-lg transition-all hover:scale-105 active:scale-95"
            >
              <Save className="w-4 h-4 mr-2" />
              {loading ? "Saving..." : "Save Settings"}
            </Button>

            <div className="pt-4 border-t border-white/10 text-white/50 text-sm">
              <p className="font-semibold mb-2">Recommended Models:</p>
              <ul className="space-y-1">
                <li>• anthropic/claude-3.5-sonnet (Best quality)</li>
                <li>• google/gemini-2.0-flash-thinking-exp (Fast)</li>
                <li>• openai/gpt-4o-mini (Cost-effective)</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
