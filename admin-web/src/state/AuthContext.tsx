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
import { currentAdmin } from "../data/mockData";
import type { AdminUser, UserRole } from "../types";

type AuthContextValue = {
  user: AdminUser;
  mode: PaletteMode;
  toggleMode: () => void;
  switchRole: (role: UserRole) => void;
  hasAccess: (roles?: UserRole[]) => boolean;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const STORAGE_KEY = "cuure-admin-theme-mode";

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AdminUser>(currentAdmin);
  const [mode, setMode] = useState<PaletteMode>("light");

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

  const switchRole = useCallback((role: UserRole) => {
    setUser((prev) => ({ ...prev, role }));
  }, []);

  const hasAccess = useCallback(
    (roles?: UserRole[]) => {
      if (!roles || roles.length === 0) return true;
      return roles.includes(user.role);
    },
    [user.role]
  );

  const value = useMemo(
    () => ({ user, mode, toggleMode, switchRole, hasAccess }),
    [user, mode, toggleMode, switchRole, hasAccess]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}