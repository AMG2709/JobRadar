"use client";
import { ThemeProvider, useTheme } from "next-themes";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type Toast = { id: number; message: string };
const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const notify = useCallback((message: string) => setToast({ id: Date.now(), message }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return <ToastContext.Provider value={notify}>
    {children}
    <div className="toast-stack" role="status" aria-live="polite">
      <AnimatePresence>{toast && <motion.div key={toast.id} className="toast" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}>
        <span className="toast-check"><Check size={17}/></span><span>{toast.message}</span>
        <button type="button" className="icon-button ml-auto" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={16}/></button>
      </motion.div>}</AnimatePresence>
    </div>
  </ToastContext.Provider>;
}

function AppEffects() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute("content", resolvedTheme === "light" ? "#f6f7fb" : "#0c0e16"));
  }, [resolvedTheme]);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* App remains online-only if registration is unavailable. */ });
  }, []);
  return null;
}

export function Providers({ nonce, children }: { nonce?: string; children: ReactNode }) {
  return <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem enableColorScheme storageKey="jobradar-theme" nonce={nonce}>
    <MotionConfig reducedMotion="user"><ToastProvider><AppEffects/>{children}</ToastProvider></MotionConfig>
  </ThemeProvider>;
}
