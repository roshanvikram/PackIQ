import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { demoLogin, fetchMe, getToken, loginUser, setToken, signupUser } from '@/services/api';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  company_name: string;
  role: string;
  is_demo?: boolean;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** Set when the server rejected the session (expired / signed out elsewhere). */
  sessionNotice: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (data: { name: string; email: string; company: string; role: string; password: string }) => Promise<void>;
  loginAsDemoUser: (email: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null, isAuthenticated: false, isLoading: true, sessionNotice: null,
  login: async () => {}, signup: async () => {}, loginAsDemoUser: async () => {}, logout: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Restore the session only if the server still accepts the token
  useEffect(() => {
    try { localStorage.removeItem('packiq_session_user'); } catch { /* old, unverified session format */ }
    if (!getToken()) { setIsLoading(false); return; }
    fetchMe()
      .then((r) => setUser(r.user))
      .catch(() => { setToken(null); setUser(null); })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser((u) => { if (u) setSessionNotice('Your session expired. Please sign in again.'); return null; });
    };
    window.addEventListener('packiq:unauthorized', onUnauthorized);
    return () => window.removeEventListener('packiq:unauthorized', onUnauthorized);
  }, []);

  const start = (res: any) => {
    setToken(res.token);
    setUser(res.user);
    setSessionNotice(null);
  };

  const login = useCallback(async (email: string, password: string) => start(await loginUser(email, password)), []);
  const signup = useCallback(async (d: { name: string; email: string; company: string; role: string; password: string }) =>
    start(await signupUser({ name: d.name, email: d.email, company_name: d.company, role: d.role, password: d.password })), []);
  const loginAsDemoUser = useCallback(async (email: string) => start(await demoLogin(email)), []);
  const logout = useCallback(() => { setToken(null); setUser(null); }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, sessionNotice, login, signup, loginAsDemoUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
