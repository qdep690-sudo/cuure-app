import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import type { PaletteMode } from "@mui/material";
import type { AdminUser, UserRole } from "../types";
import { adminApi } from "../services/adminApi";
import { clearAdminToken, getAdminToken, setAdminToken } from "../services/apiClient";

type AuthContextValue = {
  user: AdminUser;
  mode: PaletteMode;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  toggleMode: () => void;
  hasAccess: (roles?: UserRole[]) => boolean;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const STORAGE_KEY = "cuure-admin-theme-mode";

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AdminUser>({
    id: "admin-session",
    name: "Admin",
    email: "",
    role: "super_admin",
    lastActive: "",
    status: "active",
  });
  const [mode, setMode] = useState<PaletteMode>("light");
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => !!getAdminToken());

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      setMode(saved);
    }
  }, []);

  const toggleMode = useCallback(() => {
    setMode((prev) => {
      const next = prev === "light" ? "dark" : "light";
      window.localStorage.setItem(STORAGE_KEY, next);
      return next;
    });
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const result = await adminApi.login(username, password);
    setAdminToken(result.access_token);
    setUser((prev) => ({ ...prev, name: result.username, email: `${result.username}@cuure.health` }));
    setIsAuthenticated(true);
  }, []);

  const logout = useCallback(() => {
    clearAdminToken();
    setIsAuthenticated(false);
  }, []);

  const hasAccess = useCallback(
    (roles?: UserRole[]) => {
      if (!isAuthenticated) return false;
      if (!roles || roles.length === 0) return true;
      return roles.includes(user.role);
    },
    [isAuthenticated, user.role]
  );

  const value = useMemo(
    () => ({ user, mode, isAuthenticated, login, logout, toggleMode, hasAccess }),
    [user, mode, isAuthenticated, login, logout, toggleMode, hasAccess]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}