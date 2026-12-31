"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

export interface ClientUser {
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  isSuperAdmin: boolean;
  schoolId: string | null;
  schoolName: string | null;
  schoolStatus: string | null;
  receiptPrefix: string;
  enabledModules: string[];
  roles: { code: string; name: string }[];
  permissions: string[];
}

export interface SchoolSummary {
  id: string;
  name: string;
  city: string | null;
  status: string;
}

interface ToastState {
  id: number;
  message: string;
  tone: "ok" | "error";
}

interface AppContextValue {
  user: ClientUser | null;
  schools: SchoolSummary[];
  unreadNotifications: number;
  loading: boolean;
  dbConnected: boolean | null;
  dbError: string | null;
  refreshMe: () => Promise<ClientUser | null>;
  switchSchool: (schoolId: string) => Promise<void>;
  logout: () => Promise<void>;
  toast: (message: string, tone?: "ok" | "error") => void;
  can: (perm: string) => boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<ClientUser | null>(null);
  const [schools, setSchools] = useState<SchoolSummary[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [toastState, setToastState] = useState<ToastState | null>(null);

  const toast = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    const id = Date.now();
    setToastState({ id, message, tone });
    setTimeout(() => {
      setToastState((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const [hRes, meRes] = await Promise.all([
        fetch("/api/v1/health", { cache: "no-store" }),
        fetch("/api/v1/auth/me", { cache: "no-store" }),
      ]);
      const hData = await hRes.json().catch(() => ({ connected: false }));
      setDbConnected(Boolean(hData.connected));
      setDbError(hData.connected ? null : hData.error || "MySQL is not running");

      if (meRes.ok) {
        const data = await meRes.json();
        setUser(data.user);
        setSchools(data.schools || []);
        setUnreadNotifications(data.unreadNotifications || 0);
        return data.user as ClientUser;
      } else {
        setUser(null);
        setSchools([]);
        setUnreadNotifications(0);
        return null;
      }
    } catch {
      setDbConnected(false);
      setDbError("Could not reach server");
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const switchSchool = useCallback(
    async (schoolId: string) => {
      const res = await fetch("/api/v1/auth/switch-school", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId }),
      });
      if (res.ok) {
        await refreshMe();
        toast("Switched school workspace");
        router.refresh();
      } else {
        const data = await res.json().catch(() => ({}));
        toast(data.error || "Could not switch school", "error");
      }
    },
    [refreshMe, router, toast]
  );

  const logout = useCallback(async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
  }, [router]);

  const can = useCallback(
    (perm: string) => {
      if (!user) return false;
      if (user.isSuperAdmin && user.schoolId) return true;
      return user.permissions.includes(perm);
    },
    [user]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        schools,
        unreadNotifications,
        loading,
        dbConnected,
        dbError,
        refreshMe,
        switchSchool,
        logout,
        toast,
        can,
      }}
    >
      {children}
      {toastState && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] toast-pill px-5 py-3 flex items-center gap-2.5 animate-rise no-print"
        >
          {toastState.tone === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="text-[14px] font-semibold">{toastState.message}</span>
          <button
            onClick={() => setToastState(null)}
            className="ml-1 opacity-60 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
