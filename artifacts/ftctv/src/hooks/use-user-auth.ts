import { useState, useEffect } from "react";

export interface UserSession {
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  token: string;
}

const KEY = "ftctv_user_session";
const AUTH_CHANGED = "ftctv-auth-changed";

function readSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function useUserAuth() {
  const [session, setSession] = useState<UserSession | null>(readSession);

  useEffect(() => {
    const syncSession = () => setSession(readSession());
    window.addEventListener(AUTH_CHANGED, syncSession);
    window.addEventListener("storage", syncSession);
    return () => {
      window.removeEventListener(AUTH_CHANGED, syncSession);
      window.removeEventListener("storage", syncSession);
    };
  }, []);

  const login = (s: UserSession) => {
    localStorage.setItem(KEY, JSON.stringify(s));
    setSession(s);
    window.dispatchEvent(new Event(AUTH_CHANGED));
  };

  const logout = () => {
    localStorage.removeItem(KEY);
    setSession(null);
    window.dispatchEvent(new Event(AUTH_CHANGED));
  };

  return { session, login, logout, isLoggedIn: !!session };
}
