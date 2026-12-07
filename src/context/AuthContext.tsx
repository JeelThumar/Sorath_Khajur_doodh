"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import { AuthSession } from "@/types";
import {
  authenticateUser,
  clearStoredSession,
  ensureDefaultUsers,
  getStoredSession,
  saveStoredSession,
  subscribeStorage,
  syncFromSupabase,
} from "@/lib/storage";

interface AuthContextValue {
  user: AuthSession | null;
  isReady: boolean;
  login: (email: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const emptySubscribe = () => () => {};
const getClientReady = () => true;
const getServerReady = () => false;
const getServerSession = (): AuthSession | null => null;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const isReady = useSyncExternalStore(
    emptySubscribe,
    getClientReady,
    getServerReady
  );
  const user = useSyncExternalStore(
    subscribeStorage,
    getStoredSession,
    getServerSession
  );

  useEffect(() => {
    ensureDefaultUsers();
    void syncFromSupabase();

    const handleFocus = () => {
      void syncFromSupabase();
    };
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const login = useCallback((email: string, password: string) => {
    const session = authenticateUser(email, password);
    if (!session) {
      return { ok: false, error: "Invalid email or password. Please try again." };
    }
    saveStoredSession(session);
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    clearStoredSession();
  }, []);

  return (
    <AuthContext.Provider value={{ user, isReady, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
