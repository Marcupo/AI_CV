"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Trash2, FileText, Loader2 } from "lucide-react";

interface Document {
  id: string;
  filename: string;
  content_preview: string;
}

interface DocumentManagerProps {
  onDocumentsChange?: () => void;
}

export function DocumentManager({ onDocumentsChange }: DocumentManagerProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [lang, setLang] = useState<"fr" | "en">("fr");

  // Load language from localStorage and listen for changes
  useEffect(() => {
    const savedLang = localStorage.getItem("app-language");
    if (savedLang === "en" || savedLang === "fr") {
      setLang(savedLang);
    }

    const handleLanguageChange = (e: CustomEvent<"fr" | "en">) => {
      setLang(e.detail);
    };

    window.addEventListener("language-change", handleLanguageChange as EventListener);
    return () => {
      window.removeEventListener("language-change", handleLanguageChange as EventListener);
    };
  }, []);

  useEffect(() => {
    loadDocuments();
  }, []);

  const loadDocuments = async () => {
    try {
      const response = await fetch("http://localhost:8000/documents");
      const data = await response.json();
      setDocuments(data.documents || []);
    } catch (error) {
      console.error("Failed to load documents:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (documentId: string) => {
    const confirmMsg = lang === "fr" 
      ? "Êtes-vous sûr de vouloir supprimer ce document ?"
      : "Are you sure you want to delete this document?";
    if (!confirm(confirmMsg)) return;

    setDeleting(documentId);
    try {
      const response = await fetch(`http://localhost:8000/documents/${documentId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        await loadDocuments();
        if (onDocumentsChange) onDocumentsChange();
      }
    } catch (error) {
      console.error("Failed to delete document:", error);
      alert(lang === "fr" ? "Échec de la suppression du document" : "Failed to delete document");
    } finally {
      setDeleting(null);
    }
  };

  const handleClearAll = async () => {
    const confirmMsg = lang === "fr"
      ? "Êtes-vous sûr de vouloir supprimer TOUS les documents ? Cette action est irréversible."
      : "Are you sure you want to delete ALL documents? This cannot be undone.";
    if (!confirm(confirmMsg)) return;

    try {
      const response = await fetch("http://localhost:8000/documents", {
        method: "DELETE",
      });

      if (response.ok) {
        setDocuments([]);
        if (onDocumentsChange) onDocumentsChange();
      }
    } catch (error) {
      console.error("Failed to clear documents:", error);
      alert(lang === "fr" ? "Échec de la suppression des documents" : "Failed to clear documents");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-4 text-white/60">
        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
        {lang === "fr" ? "Chargement des documents..." : "Loading documents..."}
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="text-center p-4 text-white/40 text-sm">
        {lang === "fr" ? "Aucun document téléversé." : "No documents uploaded yet."}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-white/60">
          {lang === "fr" ? "Documents" : "Documents"} ({documents.length})
        </span>
        {documents.length > 0 && (
          <Button
            variant="destructive"
            size="sm"
            onClick={handleClearAll}
            className="h-7 px-2 text-xs"
          >
            {lang === "fr" ? "Tout supprimer" : "Clear All"}
          </Button>
        )}
      </div>
      
      <div className="space-y-1 max-h-48 overflow-y-auto">
        {documents.map((doc) => (
          <div
            key={doc.id}
            className="flex items-center justify-between bg-white/5 rounded-lg p-2 group hover:bg-white/10 transition-colors"
          >
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <FileText className="w-4 h-4 text-purple-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-white/80 text-sm font-medium truncate">
                  {doc.filename}
                </div>
                <div className="text-white/40 text-xs truncate">
                  {doc.content_preview}
                </div>
              </div>
            </div>
            
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDelete(doc.id)}
              disabled={deleting === doc.id}
              className="h-7 w-7 p-0 hover:bg-red-500/20 hover:text-red-400 transition-colors"
              title={lang === "fr" ? "Supprimer ce document" : "Delete this document"}
            >
              {deleting === doc.id ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Trash2 className="w-3 h-3" />
              )}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
