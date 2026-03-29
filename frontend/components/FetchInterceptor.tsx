"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { AlertTriangle, XCircle } from "lucide-react";

export function FetchInterceptor() {
  useEffect(() => {
    // Save original fetch
    const originalFetch = window.fetch;
    
    // Monkey-patch fetch to intercept network errors and specific HTTP status codes
    window.fetch = async (...args) => {
      try {
        const response = await originalFetch(...args);
        
        if (!response.ok) {
          const status = response.status;
          
          // Target criteria: 422 (Auto-Save, etc), 409 (RAG limits), 413 (Payload Too Large)
          if (status === 422 || status === 409 || status === 413) {
             const url = typeof args[0] === 'string' ? args[0] : (args[0] instanceof Request ? args[0].url : '');
             
             let message = `Erreur ${status}`;
             try {
               const clone = response.clone();
               const body = await clone.json();
               if (body.detail) {
                 message = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
               } else if (body.message) {
                 message = body.message;
               }
             } catch {
               // Fallback if not JSON
             }
             
             if (url.includes('/profile')) {
                toast(`Erreur de sauvegarde : ${message}`, {
                  position: "bottom-right",
                  icon: <XCircle className="w-5 h-5 text-red-500" />,
                  style: {
                    background: "#2a0d11",
                    color: "#fca5a5",
                    borderColor: "#7f1d1d",
                  }
                });
             } else if (url.includes('/documents')) {
                toast(`Erreur RAG : ${message}`, {
                  position: "bottom-right",
                  icon: <AlertTriangle className="w-5 h-5 text-amber-500" />,
                  style: {
                    background: "#2b1406",
                    color: "#fcd34d",
                    borderColor: "#78350f",
                  }
                });
             } else {
                toast(`Erreur réseau (${status}) : ${message}`, {
                  position: "bottom-right",
                  style: {
                    background: "#2a0d11",
                    color: "#fca5a5",
                    borderColor: "#7f1d1d",
                  }
                });
             }
          }
        }
        return response;
      } catch (error) {
         // Rethrow network errors so the caller's catch blocks can execute
         throw error;
      }
    };

    return () => {
      window.fetch = originalFetch; // cleanup
    };
  }, []);

  return null;
}
