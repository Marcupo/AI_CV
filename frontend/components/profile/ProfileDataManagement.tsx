import React, { useState, useRef } from 'react';
import { Download, Upload, AlertOctagon, AlertTriangle, X } from 'lucide-react';

interface ProfileDataManagementProps {
  lang: "fr" | "en";
  onImportSuccess: () => void;
}

export default function ProfileDataManagement({ lang, onImportSuccess }: ProfileDataManagementProps) {
  const [showImportModal, setShowImportModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const t = {
    title: lang === "fr" ? "Gestion des Données & Import / Export" : "Data Management & Import / Export",
    desc: lang === "fr" ? "Gérez vos données de profil ou réinitialisez complètement votre compte." : "Manage your profile data or completely reset your account.",
    exportBtn: lang === "fr" ? "Exporter le profil (JSON)" : "Export profile (JSON)",
    importBtn: lang === "fr" ? "Importer un profil (JSON)" : "Import profile (JSON)",
    dangerTitle: lang === "fr" ? "Zone de Danger" : "Danger Zone",
    dangerDesc: lang === "fr" ? "Actions irréversibles concernant vos données personnelles." : "Irreversible actions concerning your personal data.",
    resetBtn: lang === "fr" ? "Réinitialisation Complète (Factory Reset)" : "Complete Reset (Factory Reset)",
    resetWarning: lang === "fr" 
      ? "Attention : Cette action effacera TOUTES vos données utilisateur : Profil, Bibliothèque de documents, Historique des CV générés, et Suivi des candidatures."
      : "Warning: This action will erase ALL your user data: Profile, Document Library, Generated CV History, and Application Tracker.",
    typeToDelete: lang === "fr" ? "Tapez 'SUPPRIMER' pour confirmer :" : "Type 'DELETE' to confirm:",
    confirmWord: lang === "fr" ? "SUPPRIMER" : "DELETE",
    cancel: lang === "fr" ? "Annuler" : "Cancel",
    confirm: lang === "fr" ? "Confirmer" : "Confirm",
    importWarning: lang === "fr" ? "Attention : Ceci écrasera définitivement votre profil actuel. Continuer ?" : "Warning: This will permanently overwrite your current profile. Continue?",
    importSuccess: lang === "fr" ? "Profil importé avec succès !" : "Profile imported successfully!",
    importError: lang === "fr" ? "Fichier JSON invalide ou erreur réseau." : "Invalid JSON file or network error.",
    resetSuccess: lang === "fr" ? "Réinitialisation réussie." : "Reset successful.",
  };

  const handleExport = async () => {
    try {
      const res = await fetch("http://localhost:8000/profile");
      if (!res.ok) throw new Error("Export failed");
      const data = await res.json();

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "superapp_profile.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      setToast({ message: "Erreur lors de l'export.", type: "error" });
    }
  };

  const handleImportClick = () => {
    setShowImportModal(true);
  };

  const confirmImport = () => {
    setShowImportModal(false);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text); // Verify it's valid JSON

      const res = await fetch("http://localhost:8000/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });

      if (!res.ok) {
        throw new Error("Invalid payload");
      }

      setToast({ message: t.importSuccess, type: "success" });
      // Clear input
      if (fileInputRef.current) fileInputRef.current.value = "";
      
      onImportSuccess(); // Parent reload
    } catch (err) {
      setToast({ message: t.importError, type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async () => {
    setLoading(true);
    try {
      const res = await fetch("http://localhost:8000/profile/factory-reset", {
        method: "POST",
      });

      if (res.ok) {
        // Clear global store
        localStorage.removeItem("superapp-profile-store");
        localStorage.removeItem("user-profile");
        // Reload to apply defaults
        window.location.reload();
      } else {
        throw new Error("Reset failed");
      }
    } catch (err) {
      setToast({ message: "Erreur lors de la réinitialisation.", type: "error" });
      setLoading(false);
      setShowResetModal(false);
    }
  };

  // Toast self-dismiss
  React.useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  return (
    <div className="bg-black/20 backdrop-blur-xl rounded-2xl border border-white/10 overflow-hidden mt-6">
      <div className="p-6">
        <h2 className="text-xl font-bold text-white mb-2">{t.title}</h2>
        <p className="text-white/60 mb-6">{t.desc}</p>

        {/* Section 1: Import/Export */}
        <div className="flex flex-col sm:flex-row gap-4 mb-8">
          <button
            onClick={handleExport}
            disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white py-3 px-4 rounded-xl font-medium transition-all"
          >
            <Download className="w-5 h-5" />
            {t.exportBtn}
          </button>
          
          <button
            onClick={handleImportClick}
            disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white py-3 px-4 rounded-xl font-medium transition-all"
          >
            <Upload className="w-5 h-5" />
            {t.importBtn}
          </button>
          <input
            type="file"
            accept=".json"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
          />
        </div>


      </div>

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-slate-900 border border-white/20 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <h3 className="text-xl font-bold text-white mb-2">{t.importBtn}</h3>
            <p className="text-yellow-400 mb-6">{t.importWarning}</p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowImportModal(false)}
                className="flex-1 py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl font-medium transition-all"
              >
                {t.cancel}
              </button>
              <button
                onClick={confirmImport}
                className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-medium transition-all hover:opacity-90"
              >
                {t.confirm}
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-[110] flex items-center gap-3 px-5 py-4 rounded-xl shadow-2xl animate-in slide-in-from-bottom-4 ${
          toast.type === "success" ? "bg-green-600 text-white" : "bg-red-600 text-white"
        }`}>
          {toast.type === "success" ? <AlertTriangle className="w-5 h-5" /> : <AlertOctagon className="w-5 h-5" />}
          <span className="font-medium">{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-2 text-white/60 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
