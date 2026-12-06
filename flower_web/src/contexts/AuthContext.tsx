import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { api, SESSION_EXPIRED_EVENT, STORAGE_KEYS } from "@/api/client";
import type { AuthUser } from "@/api/types";

interface Session {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

interface AuthContextValue {
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  /** Store a session issued elsewhere — email verification signs the person straight in. */
  startSession: (session: Session) => void;
  updateUser: (user: AuthUser) => void;
  logout: (message?: string) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredUser(): AuthUser | null {
  try {
    if (!localStorage.getItem(STORAGE_KEYS.token)) return null;
    const raw = localStorage.getItem(STORAGE_KEYS.user);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Read synchronously so a reload on a deep link does not bounce through /login.
  const [user, setUser] = useState<AuthUser | null>(readStoredUser);

  const clear = () => {
    localStorage.removeItem(STORAGE_KEYS.token);
    localStorage.removeItem(STORAGE_KEYS.refreshToken);
    localStorage.removeItem(STORAGE_KEYS.user);
  };

  const logout = useCallback((message?: string) => {
    clear();
    setUser(null);
    if (message) toast.success(message);
  }, []);

  const startSession = useCallback((s: Session) => {
    localStorage.setItem(STORAGE_KEYS.token, s.accessToken);
    localStorage.setItem(STORAGE_KEYS.refreshToken, s.refreshToken);
    localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(s.user));
    setUser(s.user);
  }, []);

  const updateUser = useCallback((next: AuthUser) => {
    localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(next));
    setUser(next);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<Session>("/auth/login", { email: email.trim(), password });
      startSession(data);
      return data.user;
    },
    [startSession],
  );

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      toast.error("Session expired. Please sign in again.", { id: "session-expired" });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const value = useMemo(
    () => ({ user, login, startSession, updateUser, logout }),
    [user, login, startSession, updateUser, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
